import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { StageBadge, Spinner, LoadingPage, EmptyState, ToastContainer, formatAmount, timeAgo } from '../../../components/shared/UI';
import { useSession, useApi } from '../../../lib/hooks';

// Stage progress order for the visual tracker
const STAGES = [
  { key: 'inquiry_submitted',          label: 'Enquiry',      icon: '📝' },
  { key: 'advisor_assigned',           label: 'Advisor',      icon: '👤' },
  { key: 'details_collection',         label: 'Details',      icon: '📋' },
  { key: 'hot_lead',                   label: 'Hot Lead',     icon: '🔥' },
  { key: 'bank_matching',              label: 'Bank Match',   icon: '🔍' },
  { key: 'offers_ready',               label: 'Offers',       icon: '🏦' },
  { key: 'doc_collection_scheduled',   label: 'Doc Pickup',   icon: '📦' },
  { key: 'docs_collected',             label: 'Docs In',      icon: '✅' },
  { key: 'processing',                 label: 'Processing',   icon: '⚙️' },
  { key: 'sanctioned',                 label: 'Sanctioned',   icon: '🎉' },
  { key: 'disbursed',                  label: 'Disbursed',    icon: '💰' },
];

function StageTracker({ stage }) {
  const currentIdx = STAGES.findIndex((s) => s.key === stage);
  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex items-center min-w-max">
        {STAGES.map((s, i) => {
          const done    = i < currentIdx;
          const current = i === currentIdx;
          return (
            <div key={s.key} className="flex items-center">
              <div className="flex flex-col items-center">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg border-2 transition-all
                  ${done    ? 'bg-green-500 border-green-500 text-white'     : ''}
                  ${current ? 'bg-blue-600 border-blue-600 text-white scale-110 shadow-md' : ''}
                  ${!done && !current ? 'bg-white border-gray-300 text-gray-400' : ''}
                `}>
                  {done ? '✓' : s.icon}
                </div>
                <span className={`text-xs mt-1 font-medium whitespace-nowrap
                  ${current ? 'text-blue-600' : done ? 'text-green-600' : 'text-gray-400'}
                `}>{s.label}</span>
              </div>
              {i < STAGES.length - 1 && (
                <div className={`h-0.5 w-8 mx-1 mb-5 ${i < currentIdx ? 'bg-green-400' : 'bg-gray-200'}`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BankOffersTab({ offers }) {
  if (!offers?.length) return <EmptyState icon="🏦" message="No bank offers yet. Our team is working on finding the best options for you." />;
  return (
    <div className="space-y-4">
      {offers.map((o) => (
        <div key={o.id} className="dash-card border-l-4 border-l-blue-500">
          <div className="flex items-start justify-between flex-wrap gap-2">
            <h3 className="font-bold text-gray-900 text-base">{o.bank_name}</h3>
            <span className={`text-xs px-2 py-0.5 rounded-full font-semibold
              ${o.status === 'selected' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}
            `}>{o.status === 'selected' ? '✓ Selected' : 'Available'}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-3">
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-wide">Interest Rate</div>
              <div className="text-lg font-bold text-blue-700">{o.interest_rate ? `${o.interest_rate}%` : '—'}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-wide">Max Loan</div>
              <div className="text-base font-semibold text-gray-800">{formatAmount(o.max_loan_amount)}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-wide">Tenure</div>
              <div className="text-base font-semibold text-gray-800">{o.tenure_months ? `${o.tenure_months} months` : '—'}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-wide">Processing Fee</div>
              <div className="text-base font-semibold text-gray-800">{formatAmount(o.processing_fee)}</div>
            </div>
          </div>
          {o.special_conditions && (
            <p className="text-xs text-gray-600 mt-2 bg-yellow-50 px-3 py-2 rounded-lg">ℹ️ {o.special_conditions}</p>
          )}
        </div>
      ))}
    </div>
  );
}

function DocumentsTab({ docs }) {
  if (!docs?.length) return <EmptyState icon="📄" message="No documents requested yet." />;
  const statusIcon = { pending: '⏳', under_review: '🔍', accepted: '✅', rejected: '❌' };
  const statusColor = { pending: 'bg-gray-100 text-gray-600', under_review: 'bg-blue-100 text-blue-600', accepted: 'bg-green-100 text-green-700', rejected: 'bg-red-100 text-red-700' };
  return (
    <div className="space-y-2">
      {docs.map((doc) => (
        <div key={doc.id} className="flex items-center justify-between bg-white border border-gray-200 rounded-lg px-4 py-3">
          <span className="text-sm font-medium text-gray-800">{doc.document_name}</span>
          <div className="flex items-center gap-2">
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[doc.status]}`}>
              {statusIcon[doc.status]} {doc.status.replace('_', ' ')}
            </span>
            {doc.rejection_reason && (
              <span className="text-xs text-red-500">({doc.rejection_reason})</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function HistoryTab({ notifications }) {
  if (!notifications?.length) return <EmptyState icon="🔔" message="No updates yet." />;
  const icons = { whatsapp: '💬', sms: '📱', both: '📨' };
  return (
    <div className="space-y-2">
      {notifications.slice(0, 20).map((n) => (
        <div key={n.id} className="flex items-start gap-3 bg-white border border-gray-100 rounded-lg px-4 py-3">
          <span className="text-xl">{icons[n.channel] || '🔔'}</span>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-gray-800 capitalize">{n.template_id?.replace(/_/g, ' ')}</div>
            <div className="text-xs text-gray-400 mt-0.5">{timeAgo(n.sent_at)} via {n.channel}</div>
          </div>
          <span className={`text-xs px-1.5 py-0.5 rounded ${n.status === 'sent' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500'}`}>
            {n.status}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function CustomerDashboard() {
  const session = useSession();
  const api = useApi();
  const router = useRouter();
  const tab = router.query.tab || 'case';
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCase, setActiveCase] = useState(null);

  useEffect(() => {
    if (!session) return;
    api('/api/cases/my-cases')
      .then((data) => {
        const list = data || [];
        setCases(list);
        setActiveCase(list.find((c) => !c.is_lost && !c.is_archived) || list[0] || null);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [session]);

  if (!session || loading) return <LoadingPage />;

  const c = activeCase;

  return (
    <DashboardLayout session={session}>
      <ToastContainer />
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h2 className="text-xl font-bold text-gray-900">Welcome back, {session.name || 'there'} 👋</h2>
          <p className="text-sm text-gray-500 mt-0.5">Track your home loan journey in real time.</p>
        </div>

        {!c ? (
          <div className="dash-card text-center py-12">
            <div className="text-5xl mb-3">📝</div>
            <h3 className="text-lg font-bold text-gray-800">No active case</h3>
            <p className="text-sm text-gray-500 mt-1">Submit an enquiry from our website to get started.</p>
            <a href="/" className="btn-primary mt-4 inline-flex">Apply for a Loan</a>
          </div>
        ) : (
          <>
            {/* Case Header Card */}
            <div className="dash-card">
              <div className="flex items-start justify-between flex-wrap gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-bold text-gray-900">Case #{c.case_number}</h3>
                    <StageBadge stage={c.stage} />
                  </div>
                  <div className="text-sm text-gray-500 mt-1">
                    {c.loan_type?.replace(/_/g, ' ').toUpperCase()} · {formatAmount(c.loan_amount_required)} · Last update: {timeAgo(c.last_activity_at)}
                  </div>
                </div>
                {c.is_lost && (
                  <span className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded-full font-semibold">Case Closed</span>
                )}
              </div>

              {/* Stage Progress */}
              {!c.is_lost && (
                <div className="mt-5">
                  <StageTracker stage={c.stage} />
                </div>
              )}
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-gray-200">
              {[
                { key: 'case',      label: '🏠 Overview' },
                { key: 'offers',    label: `🏦 Offers${c.bank_offers?.length ? ` (${c.bank_offers.length})` : ''}` },
                { key: 'documents', label: `📄 Docs${c.document_checklist?.length ? ` (${c.document_checklist.length})` : ''}` },
                { key: 'history',   label: '🔔 Updates' },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => router.push(`/dashboard/customer?tab=${t.key}`, undefined, { shallow: true })}
                  className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${
                    tab === t.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div>
              {(tab === 'case' || !tab) && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="dash-card">
                    <h4 className="font-semibold text-gray-700 mb-3 text-sm uppercase tracking-wide">Loan Details</h4>
                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between"><dt className="text-gray-500">Type</dt><dd className="font-medium">{c.loan_type?.replace(/_/g, ' ') || '—'}</dd></div>
                      <div className="flex justify-between"><dt className="text-gray-500">Amount</dt><dd className="font-medium">{formatAmount(c.loan_amount_required)}</dd></div>
                      <div className="flex justify-between"><dt className="text-gray-500">Applied</dt><dd className="font-medium">{new Date(c.created_at).toLocaleDateString('en-IN')}</dd></div>
                      <div className="flex justify-between"><dt className="text-gray-500">Source</dt><dd className="font-medium capitalize">{c.source?.replace(/_/g, ' ')}</dd></div>
                    </dl>
                  </div>
                  <div className="dash-card">
                    <h4 className="font-semibold text-gray-700 mb-3 text-sm uppercase tracking-wide">Next Steps</h4>
                    <p className="text-sm text-gray-600 leading-relaxed">
                      {c.stage === 'inquiry_submitted' && "Our advisor will call you within 24 hours to understand your requirements."}
                      {c.stage === 'advisor_assigned' && "Your advisor will call you soon to collect details for bank matching."}
                      {c.stage === 'details_collection' && "Your advisor is collecting your financial details. Please keep documents ready."}
                      {c.stage === 'hot_lead' && "Your advisor is working on finding the best bank options for you."}
                      {c.stage === 'bank_matching' && "Our team is comparing rates across 70+ banks. You'll hear back soon."}
                      {c.stage === 'offers_ready' && "Bank offers are ready! Check the Offers tab or wait for our advisor's call."}
                      {c.stage === 'doc_collection_scheduled' && "Our doc executive will visit you for document pickup. Please keep them ready."}
                      {c.stage === 'docs_collected' && "Documents received! Your file is being processed at the bank."}
                      {c.stage === 'processing' && "Your loan is being processed at the bank. We'll update you soon."}
                      {c.stage === 'sanctioned' && "Congratulations! Your loan is sanctioned. Your advisor will guide you on next steps."}
                      {c.stage === 'disbursed' && "🎉 Your loan has been disbursed. Thank you for choosing SmilingLoans!"}
                    </p>
                  </div>
                </div>
              )}
              {tab === 'offers'    && <BankOffersTab offers={c.bank_offers} />}
              {tab === 'documents' && <DocumentsTab docs={c.document_checklist} />}
              {tab === 'history'   && <HistoryTab notifications={c.notifications} />}
            </div>

            {/* Multiple Cases */}
            {cases.length > 1 && (
              <div className="dash-card">
                <h4 className="font-semibold text-gray-700 mb-3 text-sm">Other Cases</h4>
                <div className="space-y-2">
                  {cases.filter((cc) => cc.id !== c.id).map((cc) => (
                    <button key={cc.id} onClick={() => setActiveCase(cc)}
                      className="w-full flex items-center justify-between bg-gray-50 hover:bg-blue-50 border border-gray-200 rounded-lg px-4 py-2 text-sm transition-colors">
                      <span className="font-medium">#{cc.case_number}</span>
                      <StageBadge stage={cc.stage} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Support */}
        <div className="dash-card bg-blue-50 border-blue-200">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📞</span>
            <div>
              <div className="font-semibold text-blue-900 text-sm">Need help?</div>
              <a href="tel:+919650062354" className="text-blue-700 font-bold text-base hover:underline">+91 96500 62354</a>
            </div>
            <a href="https://wa.me/919650062354" target="_blank" rel="noreferrer" className="ml-auto btn-primary text-xs py-1.5">WhatsApp Us</a>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
