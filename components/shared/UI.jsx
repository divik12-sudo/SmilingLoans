import { useState, useEffect } from 'react';

// ─── Stage → human label ────────────────────────────────────
const STAGE_LABELS = {
  inquiry_submitted:          'Enquiry Received',
  advisor_assigned:           'Advisor Assigned',
  details_collection:         'Details Being Collected',
  hot_lead:                   'Hot Lead',
  bank_matching:              'Finding Best Banks',
  offers_ready:               'Offers Ready',
  doc_collection_scheduled:   'Doc Pickup Scheduled',
  docs_collected:             'Documents Collected',
  processing:                 'Processing at Bank',
  sanctioned:                 'Loan Sanctioned 🎉',
  disbursed:                  'Loan Disbursed ✅',
  lost:                       'Case Closed',
};

// ─── StageBadge ─────────────────────────────────────────────
export function StageBadge({ stage }) {
  return (
    <span className={`stage-pill stage-${stage}`}>
      {STAGE_LABELS[stage] || stage}
    </span>
  );
}

// ─── PriorityBadge ──────────────────────────────────────────
export function PriorityBadge({ priority }) {
  const labels = { p1: '🔴 P1 Urgent', p2: '🟠 P2 High', p3: '🟡 P3 Medium', p4: '⚪ P4 Normal' };
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full badge-${priority}`}>
      {labels[priority] || priority}
    </span>
  );
}

// ─── Spinner ────────────────────────────────────────────────
export function Spinner({ size = 'md' }) {
  const s = { sm: 'h-4 w-4', md: 'h-6 w-6', lg: 'h-10 w-10' }[size];
  return <div className={`inline-block ${s} border-2 border-blue-600 border-t-transparent rounded-full animate-spin`} />;
}

// ─── Loading page ───────────────────────────────────────────
export function LoadingPage() {
  return (
    <div className="flex-1 flex items-center justify-center min-h-[400px]">
      <div className="text-center">
        <Spinner size="lg" />
        <p className="mt-3 text-gray-500 text-sm">Loading...</p>
      </div>
    </div>
  );
}

// ─── Toast system ───────────────────────────────────────────
let toastCallback = null;
export function registerToast(fn) { toastCallback = fn; }
export function toast(message, type = 'success') {
  if (toastCallback) toastCallback(message, type);
}

export function ToastContainer() {
  const [toasts, setToasts] = useState([]);
  useEffect(() => {
    registerToast((message, type) => {
      const id = Date.now();
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
    });
  }, []);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div key={t.id} className={t.type === 'error' ? 'toast-error' : 'toast-success'}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

// ─── Modal ──────────────────────────────────────────────────
export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const handle = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [onClose]);

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-xl leading-none">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ─── Empty State ────────────────────────────────────────────
export function EmptyState({ icon = '📭', message = 'Nothing here yet' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-gray-400">
      <div className="text-5xl mb-3">{icon}</div>
      <p className="text-sm">{message}</p>
    </div>
  );
}

// ─── Confirm Dialog ─────────────────────────────────────────
export function ConfirmDialog({ title, message, onConfirm, onCancel, danger = false }) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="text-sm text-gray-600 mb-6">{message}</p>
      <div className="flex gap-3 justify-end">
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
        <button onClick={onConfirm} className={danger ? 'btn-danger' : 'btn-primary'}>Confirm</button>
      </div>
    </Modal>
  );
}

// ─── Stat Card ──────────────────────────────────────────────
export function StatCard({ icon, label, value, color = 'blue', sub }) {
  const colors = {
    blue:   'bg-blue-50 text-blue-600',
    green:  'bg-green-50 text-green-600',
    orange: 'bg-orange-50 text-orange-600',
    red:    'bg-red-50 text-red-600',
    purple: 'bg-purple-50 text-purple-600',
    gray:   'bg-gray-100 text-gray-600',
  };
  return (
    <div className="stat-card">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl flex-shrink-0 ${colors[color]}`}>
        {icon}
      </div>
      <div>
        <div className="text-2xl font-bold text-gray-900">{value}</div>
        <div className="text-xs text-gray-500 font-medium">{label}</div>
        {sub && <div className="text-xs text-gray-400 mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}

// ─── Format helpers ─────────────────────────────────────────
export function formatAmount(amount) {
  if (!amount) return '—';
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
  if (amount >= 100000)   return `₹${(amount / 100000).toFixed(1)}L`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 2)   return 'just now';
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7)   return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-IN');
}
