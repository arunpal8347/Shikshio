import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { Card } from '../../components/Card.jsx';
import { Table } from '../../components/Modal.jsx';

export function SuperAdminAuditLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadLogs() {
      try {
        const res = await api.get('/super-admin/audit-logs');
        setLogs(Array.isArray(res.data.data) ? res.data.data : res.data.data?.logs || []);
      } catch (err) {
        console.error('Failed to load audit logs', err);
      } finally {
        setLoading(false);
      }
    }
    loadLogs();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Security Audit Logs</h2>
          <p className="text-xs text-slate-500">Immutable ledger of administrative actions and tenant state transitions</p>
        </div>
      </div>

      <Card>
        <Table headers={['Timestamp', 'Action', 'Category', 'Actor', 'Details']}>
          {logs.map((l) => (
            <tr key={l._id} className="hover:bg-slate-50">
              <td className="px-4 py-3 text-xs text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
              <td className="px-4 py-3">
                <span className="px-2 py-0.5 bg-slate-100 text-slate-800 font-mono text-[11px] font-semibold rounded">
                  {l.action}
                </span>
              </td>
              <td className="px-4 py-3 text-xs text-slate-700 font-medium capitalize">{l.category}</td>
              <td className="px-4 py-3 text-xs text-slate-500">{l.userName || l.userRole || 'System'}</td>
              <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">
                {JSON.stringify(l.details || {})}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
