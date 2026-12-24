import mongoose from 'mongoose';
import { getTenantContext } from '../utils/asyncLocalStorage.js';

/**
 * Mongoose plugin that enforces tenant isolation.
 * Applied to every tenant-scoped model.
 * 
 * - Adds `schoolId` field (required, indexed)
 * - Injects `schoolId` filter into every find/findOne/update/delete/count/countDocuments/aggregate
 * - Auto-sets `schoolId` on create
 * - Prevents changing `schoolId` on update
 * - Throws if no tenant context exists when querying
 */
export default function tenantPlugin(schema, options = {}) {
  // Add schoolId field
  schema.add({
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      required: options.optional ? false : true,
      index: options.uniqueSchoolId ? { unique: true } : options.skipSchoolIdIndex ? false : true,
      immutable: true, // Cannot be changed after creation
    },
  });

  // Add compound index with schoolId as prefix for common queries
  if (options.compoundIndexes) {
    for (const fields of options.compoundIndexes) {
      const index = { schoolId: 1, ...fields };
      schema.index(index);
    }
  }

  // Auto-set schoolId on validate (runs before save validation)
  // Using 'validate' ensures schoolId is set BEFORE Mongoose checks required fields
  schema.pre('validate', function (next) {
    if (this.isNew && !this.schoolId) {
      const ctx = getTenantContext();
      if (!ctx?.schoolId) {
        if (options.optional) {
          return next();
        }
        return next(new Error('Tenant context required: cannot save tenant-scoped document without schoolId'));
      }
      this.schoolId = ctx.schoolId;
    }
    next();
  });

  // Auto-set schoolId on insertMany
  schema.pre('insertMany', function (next, docs) {
    const ctx = getTenantContext();
    if (!ctx?.schoolId) {
      if (options.optional) {
        return next();
      }
      return next(new Error('Tenant context required: cannot insertMany without schoolId'));
    }
    for (const doc of docs) {
      if (!doc.schoolId) {
        doc.schoolId = ctx.schoolId;
      }
    }
    next();
  });

  // List of query operations to intercept
  const queryOps = [
    'find', 'findOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace',
    'updateOne', 'updateMany', 'deleteOne', 'deleteMany',
    'countDocuments', 'estimatedDocumentCount', 'distinct',
    'replaceOne',
  ];

  for (const op of queryOps) {
    schema.pre(op, function () {
      // Skip tenant injection if explicitly marked (for internal/admin queries)
      if (this.getOptions()?._skipTenantCheck) {
        return;
      }

      const ctx = getTenantContext();
      if (!ctx?.schoolId) {
        throw new Error(
          `Tenant context required: cannot execute ${op} on a tenant-scoped model without tenant context. ` +
          'Ensure the request passes through the tenant resolver middleware.'
        );
      }

      // Inject schoolId into the query filter
      const filter = this.getFilter();
      if (!filter.schoolId) {
        this.where({ schoolId: ctx.schoolId });
      }
    });
  }

  // Intercept aggregate to prepend $match with schoolId
  schema.pre('aggregate', function () {
    if (this.options?._skipTenantCheck) {
      return;
    }

    const ctx = getTenantContext();
    if (!ctx?.schoolId) {
      throw new Error(
        'Tenant context required: cannot execute aggregate on a tenant-scoped model without tenant context.'
      );
    }

    // Prepend a $match stage for schoolId
    const pipeline = this.pipeline();
    const hasSchoolMatch = pipeline.length > 0 &&
      pipeline[0].$match &&
      pipeline[0].$match.schoolId;

    if (!hasSchoolMatch) {
      this.pipeline().unshift({
        $match: { schoolId: new mongoose.Types.ObjectId(ctx.schoolId) },
      });
    }
  });

  // Prevent schoolId from being changed in updates
  schema.pre(['findOneAndUpdate', 'updateOne', 'updateMany', 'replaceOne'], function () {
    const update = this.getUpdate();
    if (update) {
      // Check $set
      if (update.$set?.schoolId) {
        throw new Error('Cannot modify schoolId on a tenant-scoped document');
      }
      // Check top-level (for replaceOne)
      if (update.schoolId && !this.getFilter().schoolId) {
        throw new Error('Cannot modify schoolId on a tenant-scoped document');
      }
    }
  });
}
