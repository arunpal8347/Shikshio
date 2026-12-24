import mongoose from 'mongoose';

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    basePrice: { type: Number, required: true, min: 0 },
    offerPrice: { type: Number, default: null, min: 0 },
    offerLabel: { type: String, default: '', trim: true },
    offerEndsAt: { type: Date, default: null },
    durationDays: { type: Number, required: true, default: 365, min: 1 },
    isActive: { type: Boolean, default: true, index: true },
    features: [{ type: String, trim: true }],
    currency: { type: String, default: 'INR', uppercase: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

/**
 * Get the effective price for this plan.
 * offerPrice if the offer is active (offerEndsAt is in the future or null with offerPrice set).
 */
planSchema.methods.getEffectivePrice = function () {
  if (
    this.offerPrice != null &&
    this.offerPrice > 0 &&
    (!this.offerEndsAt || new Date(this.offerEndsAt) > new Date())
  ) {
    return this.offerPrice;
  }
  return this.basePrice;
};

planSchema.methods.toPublic = function () {
  const effectivePrice = this.getEffectivePrice();
  const isOfferActive =
    this.offerPrice != null &&
    this.offerPrice > 0 &&
    (!this.offerEndsAt || new Date(this.offerEndsAt) > new Date());

  return {
    id: this._id,
    name: this.name,
    basePrice: this.basePrice,
    effectivePrice,
    ...(isOfferActive && {
      offerPrice: this.offerPrice,
      offerLabel: this.offerLabel,
      offerEndsAt: this.offerEndsAt,
    }),
    durationDays: this.durationDays,
    features: this.features,
    currency: this.currency,
  };
};

// Plan is NOT tenant-scoped
const Plan = mongoose.model('Plan', planSchema);
export default Plan;
