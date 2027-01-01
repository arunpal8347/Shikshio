import React from 'react';

export function Modal({ isOpen, onClose, title, maxWidth = 'max-w-lg', children }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className={`relative bg-white rounded-2xl ${maxWidth} w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-xl border border-slate-200`}>
        <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100 mb-4">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 pr-2">{title}</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 rounded-lg p-1 shrink-0"
          >
            ✕
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Table({ headers = [], children }) {
  return (
    <div className="overflow-x-auto border border-slate-200 rounded-xl">
      <table className="w-full text-left text-sm text-slate-600">
        <thead className="bg-slate-50 text-xs font-semibold text-slate-700 uppercase border-b border-slate-200">
          <tr>
            {headers.map((h, idx) => (
              <th key={idx} className="px-4 py-3">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {children}
        </tbody>
      </table>
    </div>
  );
}
