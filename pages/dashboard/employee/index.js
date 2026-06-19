import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { StageBadge, PriorityBadge, Spinner, LoadingPage, EmptyState, Modal, ToastContainer, StatCard, toast, formatAmount, timeAgo } from '../../../components/shared/UI';
import { useSession, useApi } from '../../../lib/hooks';

const STAGES = [
  'inquiry_submitted','advisor_assigned','details_collection','hot_lead',
  'bank_matching','offers_ready','doc_collection_scheduled','docs_collected',
  'processing','sanctioned','disbursed',
];

const LOST_REASONS = [
  { value: 'went_to_another_broker', label: 'Went to another broker' },
  { value: 'loan_rejected',          label: 'Loan rejected' },
  { value: 'changed_mind',           label: 'Changed mind' },
  { value: 'stopped_responding',     label: 'Not responding' },
  { value: 'not_eligible',           label: 'Not eligible' },
  { value: 'will_come_back',         label: 'Will come back later' },
  { value: 'other',                  label: 'Other' },
];

function CaseRow({ c, onClick }) {
  return (
    <tr onClick={onClick} className="cursor-pointer hover:bg-blue-50">
      <td className="px-4 py-3">
        <div className="font-semibold text-sm text-blue-700">#{c.case_number}</div>
        <div className="text-xs text-gray-400">{timeAgo(c.created_at)}</div>
      </td>
      <td className="px-4 py-3">
        <div className="font-medium text-sm">{c.customers?.name || '—'}</div>
        <a href={`tel:${c.customers?.phone}`} className="text-xs text-blue-600 hover:underline" onClick={(e) => e.stopPropagation()}>
          📞 {c.customers?.phone}
        </a>
      </td>
      <td className="px-4 py-3 hidden sm:table-cell">
        <div className="text-xs text-gray-600">{c.loan_type?.replace(/_/g, ' ')}</div>
        <div className="text-xs font-medium">{formatAmount(c.loan_amount_required)}</div>
      </td>
      <td className="px-4 py-3"><StageBadge stage={c.stage} /></td>
      <td className="px-4 py-3"><PriorityBadge priority={c.priority} /></td>
      <td className="px-4 py-3 text-xs text-gray-400">{timeAgo(c.last_activity_at)}</td>
    </tr>
  );
}

function CaseDetailPanel({ caseId, onClose, onUpdate }) {
  const api = useApi();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');
  const [newNote, setNewNote] = useState('');
  const [detailForm, setDetailForm] = useState({});
  const [lostReason, setLostReason] = useState('');
  const [lostText, setLostText] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    api(`/api/cases/${caseId}`)
      .then((d) => { setData(d); setDetailForm(d.case_details || {}); })
      .catch(console.error)
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [caseId]);

  const patch = async (action, payload) => {
    setSaving(true);
    try {
      await api(`/api/cases/${caseId}`, { method: 'PATCH', body: JSON.stringify({ action, payload }) });
      toast('Saved successfully');
      load();
      onUpdate?.();
    } catch (err) { toast(err.message, 'error'); }
    finally { setSaving(false); }
  };

  if (loading) return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl p-8 text-center"><Spinner /></div>
    </div>
  );
  if (!data) return null;

  const c = data;
  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 flex-shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-gray-900">#{c.case_number}</span>
              <StageBadge stage={c.stage} />
              <PriorityBadge priority={c.priority} />
            </div>
            <div className="text-sm text-gray-500 mt-0.5">
              <a href={`tel:${c.customers?.phone}`} className="text-blue-600 hover:underline font-semibold">📞 {c.customers?.phone}</a>
              {' '}· {c.customers?.name}
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none ml-4">✕</button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-5 pt-3 flex-shrink-0 overflow-x-auto">
          {[['overview','📋 Overview'],['details','📝 Details'],['notes','💬 Notes'],['actions','⚡ Actions']].map(([k,l]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`pb-2 px-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${tab===k?'border-blue-600 text-blue-600':'border-transparent text-gray-500'}`}>
              {l}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

          {/* Overview */}
          {tab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ['Customer', c.customers?.name],
                  ['Phone', c.customers?.phone],
                  ['City', c.customers?.city || '—'],
                  ['Email', c.customers?.email || '—'],
                  ['Loan Type', c.loan_type?.replace(/_/g,' ') || '—'],
                  ['Amount', formatAmount(c.loan_amount_required)],
                  ['Source', c.source?.replace(/_/g,' ')],
                  ['Created', new Date(c.created_at).toLocaleDateString('en-IN')],
                  ['Last Activity', timeAgo(c.last_activity_at)],
                ].map(([k,v]) => (
                  <div key={k} className="bg-gray-50 rounded-lg px-3 py-2">
                    <div className="text-xs text-gray-500 uppercase tracking-wide">{k}</div>
                    <div className="font-semibold text-gray-900 mt-0.5 truncate">{v || '—'}</div>
                  </div>
                ))}
              </div>
              {/* Bank offers */}
              {c.bank_offers?.length > 0 && (
                <div>
                  <h4 className="font-semibold text-sm text-gray-700 mb-2">Bank Offers</h4>
                  {c.bank_offers.map((o) => (
                    <div key={o.id} className="bg-blue-50 rounded-lg px-3 py-2 text-sm flex justify-between">
                      <span className="font-medium">{o.bank_name}</span>
                      <span className="text-blue-700 font-bold">{o.interest_rate}% · {formatAmount(o.max_loan_amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Details collection form */}
          {tab === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase">Employment Type</label>
                  <select className="sl-select mt-1" value={detailForm.employment_type||''} onChange={(e)=>setDetailForm({...detailForm,employment_type:e.target.value})}>
                    <option value="">Select...</option>
                    <option value="salaried">Salaried</option>
                    <option value="self_employed">Self Employed</option>
                    <option value="business_owner">Business Owner</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase">Monthly Income (₹)</label>
                  <input className="sl-input mt-1" type="number" value={detailForm.monthly_income||''} onChange={(e)=>setDetailForm({...detailForm,monthly_income:e.target.value})} placeholder="e.g. 80000" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase">Company Name</label>
                  <input className="sl-input mt-1" value={detailForm.company_name||''} onChange={(e)=>setDetailForm({...detailForm,company_name:e.target.value})} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase">CIBIL Score</label>
                  <input className="sl-input mt-1" type="number" value={detailForm.cibil_score||''} onChange={(e)=>setDetailForm({...detailForm,cibil_score:e.target.value})} placeholder="300-900" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase">Property Type</label>
                  <select className="sl-select mt-1" value={detailForm.property_type||''} onChange={(e)=>setDetailForm({...detailForm,property_type:e.target.value})}>
                    <option value="">Select...</option>
                    <option value="under_construction">Under Construction</option>
                    <option value="ready_to_move">Ready to Move</option>
                    <option value="plot">Plot</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase">Property Value (₹)</label>
                  <input className="sl-input mt-1" type="number" value={detailForm.property_value||''} onChange={(e)=>setDetailForm({...detailForm,property_value:e.target.value})} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase">Existing EMIs (₹)</label>
                  <input className="sl-input mt-1" type="number" value={detailForm.existing_emis||''} onChange={(e)=>setDetailForm({...detailForm,existing_emis:e.target.value})} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase">Property Location</label>
                  <input className="sl-input mt-1" value={detailForm.property_location||''} onChange={(e)=>setDetailForm({...detailForm,property_location:e.target.value})} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase">Special Notes</label>
                <textarea className="sl-input mt-1 h-20 resize-none" value={detailForm.special_notes||''} onChange={(e)=>setDetailForm({...detailForm,special_notes:e.target.value})} />
              </div>
              <button onClick={() => patch('update_details', detailForm)} disabled={saving} className="btn-primary w-full">
                {saving ? <Spinner size="sm"/> : '💾 Save Details'}
              </button>
            </div>
          )}

          {/* Notes */}
          {tab === 'notes' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input className="sl-input flex-1" placeholder="Add internal note..." value={newNote} onChange={(e)=>setNewNote(e.target.value)}
                  onKeyDown={(e)=>{ if(e.key==='Enter'&&newNote.trim()){ patch('add_note',{note:newNote}); setNewNote(''); }}} />
                <button onClick={()=>{ if(newNote.trim()){ patch('add_note',{note:newNote}); setNewNote(''); }}} className="btn-primary" disabled={saving}>Add</button>
              </div>
              {c.case_notes?.length > 0 ? (
                <div className="space-y-2">
                  {c.case_notes.slice().reverse().map((n) => (
                    <div key={n.id} className="bg-gray-50 rounded-lg px-3 py-2">
                      <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                        <span className="font-medium text-gray-600">{n.note_by_name} ({n.note_by_role})</span>
                        <span>{timeAgo(n.created_at)}</span>
                      </div>
                      <p className="text-sm text-gray-800">{n.note}</p>
                    </div>
                  ))}
                </div>
              ) : <EmptyState icon="💬" message="No notes yet" />}
            </div>
          )}

          {/* Actions */}
          {tab === 'actions' && (
            <div className="space-y-4">
              {/* Change Stage */}
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">Move to Stage</label>
                <div className="grid grid-cols-2 gap-2">
                  {STAGES.filter((s)=>s!==c.stage && s!=='inquiry_submitted').map((s)=>(
                    <button key={s} onClick={()=>patch('change_stage',{stage:s})} disabled={saving}
                      className="text-left text-xs px-3 py-2 bg-gray-50 hover:bg-blue-50 border border-gray-200 rounded-lg font-medium capitalize transition-colors">
                      {s.replace(/_/g,' ')}
                    </button>
                  ))}
                </div>
              </div>
              {/* Mark Lost */}
              {c.stage !== 'lost' && (
                <div className="border-t pt-4">
                  <label className="text-xs font-semibold text-red-600 uppercase mb-2 block">Mark as Lost</label>
                  <select className="sl-select mb-2" value={lostReason} onChange={(e)=>setLostReason(e.target.value)}>
                    <option value="">Select reason...</option>
                    {LOST_REASONS.map((r)=><option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  <input className="sl-input mb-2" placeholder="Additional notes (optional)" value={lostText} onChange={(e)=>setLostText(e.target.value)} />
                  <button onClick={()=>{ if(!lostReason){ toast('Select a reason','error'); return; } patch('mark_lost',{reason:lostReason,reason_text:lostText}); }} className="btn-danger w-full" disabled={saving||!lostReason}>
                    Mark as Lost
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function EmployeeDashboard() {
  const session = useSession();
  const api = useApi();
  const router = useRouter();
  const tab = router.query.tab || 'leads';
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCase, setSelectedCase] = useState(null);
  const [search, setSearch] = useState('');

  const load = () => {
    setLoading(true);
    api('/api/cases?is_archived=false')
      .then((d) => setCases(d?.cases || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { if (session) load(); }, [session]);

  if (!session) return <LoadingPage />;

  const filtered = cases.filter((c) => {
    const q = search.toLowerCase();
    return !q || c.case_number?.toLowerCase().includes(q) || c.customers?.name?.toLowerCase().includes(q) || c.customers?.phone?.includes(q);
  });

  const p1 = filtered.filter((c) => c.priority === 'p1');
  const p2 = filtered.filter((c) => c.priority === 'p2');
  const active = filtered.filter((c) => !c.is_lost);
  const followups = filtered.filter((c) => ['offers_ready', 'bank_matching', 'hot_lead'].includes(c.stage));

  const stats = [
    { icon: '📋', label: 'Total Leads', value: cases.length, color: 'blue' },
    { icon: '🔴', label: 'P1 Urgent', value: p1.length, color: 'red' },
    { icon: '🔁', label: 'Follow-ups', value: followups.length, color: 'orange' },
    { icon: '✅', label: 'Disbursed', value: cases.filter((c) => c.stage === 'disbursed').length, color: 'green' },
  ];

  const displayCases = tab === 'calling' ? p1 : tab === 'followup' ? followups : active;

  return (
    <DashboardLayout session={session}>
      <ToastContainer />
      {selectedCase && <CaseDetailPanel caseId={selectedCase} onClose={() => setSelectedCase(null)} onUpdate={load} />}

      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Welcome, {session.name} 👋</h2>
          <p className="text-sm text-gray-500">Your assigned leads and follow-ups.</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {stats.map((s) => <StatCard key={s.label} {...s} />)}
        </div>

        <div className="dash-card">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h3 className="font-bold text-gray-900">
              {tab === 'calling' ? '📞 Calling List (P1 Urgent)' : tab === 'followup' ? '🔁 Follow-ups Due' : '📋 My Leads'}
            </h3>
            <input className="sl-input w-full sm:w-64" placeholder="Search by name, phone, case#..." value={search} onChange={(e)=>setSearch(e.target.value)} />
          </div>

          {loading ? (
            <div className="flex justify-center py-10"><Spinner /></div>
          ) : displayCases.length === 0 ? (
            <EmptyState icon="📭" message="No cases here." />
          ) : (
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="sl-table">
                <thead><tr>
                  <th>Case #</th><th>Customer</th><th className="hidden sm:table-cell">Loan</th><th>Stage</th><th>Priority</th><th>Last Active</th>
                </tr></thead>
                <tbody>
                  {displayCases.map((c) => <CaseRow key={c.id} c={c} onClick={() => setSelectedCase(c.id)} />)}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
