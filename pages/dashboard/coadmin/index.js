import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { StageBadge, PriorityBadge, Spinner, LoadingPage, EmptyState, Modal, ToastContainer, StatCard, toast, formatAmount, timeAgo } from '../../../components/shared/UI';
import { useSession, useApi } from '../../../lib/hooks';

function AddOfferModal({ c, onClose, onSaved }) {
  const api = useApi();
  const [form, setForm] = useState({ bank_name:'', interest_rate:'', max_loan_amount:'', tenure_months:'', processing_fee:'', special_conditions:'' });
  const [saving, setSaving] = useState(false);
  const f = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const save = async (andShare) => {
    if (!form.bank_name) { toast('Bank name required','error'); return; }
    setSaving(true);
    try {
      const saved = await api('/api/bank-offers', { method:'POST', body: JSON.stringify({ case_id:c.id, ...form }) });
      if (andShare && saved?.id) {
        await api('/api/bank-offers', { method:'PATCH', body: JSON.stringify({ offer_id: saved.id, status:'shared', notify_customer:true }) });
        toast('Offer added & shared with customer!');
      } else { toast('Offer added!'); }
      onSaved(); onClose();
    } catch (err) { toast(err.message,'error'); }
    finally { setSaving(false); }
  };
  return (
    <Modal title={"Add Offer - #"+c.case_number} onClose={onClose}>
      <div className="space-y-3">
        <div><label className="text-xs font-semibold text-gray-600 uppercase">Bank Name *</label>
          <input className="sl-input mt-1" placeholder="e.g. HDFC Bank" value={form.bank_name} onChange={f('bank_name')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-xs font-semibold text-gray-600 uppercase">Rate (%)</label>
            <input className="sl-input mt-1" type="number" step="0.01" value={form.interest_rate} onChange={f('interest_rate')} /></div>
          <div><label className="text-xs font-semibold text-gray-600 uppercase">Max Loan (Rs)</label>
            <input className="sl-input mt-1" type="number" value={form.max_loan_amount} onChange={f('max_loan_amount')} /></div>
          <div><label className="text-xs font-semibold text-gray-600 uppercase">Tenure (mo)</label>
            <input className="sl-input mt-1" type="number" value={form.tenure_months} onChange={f('tenure_months')} /></div>
          <div><label className="text-xs font-semibold text-gray-600 uppercase">Proc. Fee (Rs)</label>
            <input className="sl-input mt-1" type="number" value={form.processing_fee} onChange={f('processing_fee')} /></div>
        </div>
        <div><label className="text-xs font-semibold text-gray-600 uppercase">Special Conditions</label>
          <textarea className="sl-input mt-1 h-14 resize-none" value={form.special_conditions} onChange={f('special_conditions')} /></div>
        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button onClick={()=>save(false)} disabled={saving} className="btn-primary flex-1">{saving?<Spinner size="sm"/>:'Save Draft'}</button>
        </div>
        <button onClick={()=>save(true)} disabled={saving} className="btn-success w-full">{saving?<Spinner size="sm"/>:'Save & Notify Customer'}</button>
      </div>
    </Modal>
  );
}

function ScheduleModal({ c, onClose, onSaved }) {
  const api = useApi();
  const [docBoys, setDocBoys] = useState([]);
  const [form, setForm] = useState({ doc_boy_id:'', collection_address:'', collection_date:'', time_slot:'morning', notes:'' });
  const [saving, setSaving] = useState(false);
  useEffect(() => { api('/api/docboys').then((d)=>setDocBoys(Array.isArray(d)?d:[])).catch(()=>{}); }, []);
  const f = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const save = async () => {
    if (!form.doc_boy_id||!form.collection_address||!form.collection_date) { toast('All fields required','error'); return; }
    setSaving(true);
    try {
      await api('/api/collection-tasks', { method:'POST', body: JSON.stringify({ case_id:c.id, ...form }) });
      toast('Pickup scheduled & customer notified!'); onSaved(); onClose();
    } catch (err) { toast(err.message,'error'); }
    finally { setSaving(false); }
  };
  return (
    <Modal title={"Schedule Pickup - #"+c.case_number} onClose={onClose}>
      <div className="space-y-3">
        <div><label className="text-xs font-semibold text-gray-600 uppercase">Doc Boy *</label>
          <select className="sl-select mt-1" value={form.doc_boy_id} onChange={f('doc_boy_id')}>
            <option value="">Select...</option>
            {docBoys.map((d)=><option key={d.id} value={d.id}>{d.name} - {d.phone}</option>)}
          </select></div>
        <div><label className="text-xs font-semibold text-gray-600 uppercase">Address *</label>
          <textarea className="sl-input mt-1 h-14 resize-none" value={form.collection_address} onChange={f('collection_address')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-xs font-semibold text-gray-600 uppercase">Date *</label>
            <input className="sl-input mt-1" type="date" min={new Date().toISOString().split('T')[0]} value={form.collection_date} onChange={f('collection_date')} /></div>
          <div><label className="text-xs font-semibold text-gray-600 uppercase">Slot *</label>
            <select className="sl-select mt-1" value={form.time_slot} onChange={f('time_slot')}>
              <option value="morning">Morning 9-12</option>
              <option value="afternoon">Afternoon 12-4</option>
              <option value="evening">Evening 4-8</option>
            </select></div>
        </div>
        <div><label className="text-xs font-semibold text-gray-600 uppercase">Notes</label>
          <input className="sl-input mt-1" value={form.notes} onChange={f('notes')} /></div>
        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button onClick={save} disabled={saving} className="btn-primary flex-1">{saving?<Spinner size="sm"/>:'Schedule'}</button>
        </div>
      </div>
    </Modal>
  );
}

export default function CoAdminDashboard() {
  const session = useSession();
  const api = useApi();
  const router = useRouter();
  const tab = router.query.tab || 'hotleads';
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [offerCase, setOfferCase] = useState(null);
  const [pickupCase, setPickupCase] = useState(null);
  const load = () => { setLoading(true); api('/api/cases?is_archived=false&is_lost=false').then((d)=>setCases(d?.cases||[])).catch(console.error).finally(()=>setLoading(false)); };
  useEffect(() => { if (session) load(); }, [session]);
  if (!session) return <LoadingPage />;
  const hotLeads = cases.filter((c)=>['hot_lead','bank_matching','offers_ready','details_collection'].includes(c.stage));
  const p1 = cases.filter((c)=>c.priority==='p1');
  return (
    <DashboardLayout session={session}>
      <ToastContainer />
      {offerCase  && <AddOfferModal  c={offerCase}  onClose={()=>setOfferCase(null)}  onSaved={load} />}
      {pickupCase && <ScheduleModal  c={pickupCase} onClose={()=>setPickupCase(null)} onSaved={load} />}
      <div className="space-y-5">
        <div><h2 className="text-xl font-bold text-gray-900">Co-Admin Dashboard</h2><p className="text-sm text-gray-500">Bank offers, hot leads and pickups.</p></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard icon="fire"   label="Hot Leads"    value={hotLeads.length}  color="orange" />
          <StatCard icon="alert"  label="P1 Urgent"    value={p1.length}        color="red" />
          <StatCard icon="folder" label="Total Active" value={cases.length}     color="blue" />
          <StatCard icon="check"  label="Disbursed"    value={cases.filter((c)=>c.stage==='disbursed').length} color="green" />
        </div>
        <div className="flex gap-2 border-b border-gray-200">
          {[['hotleads','Hot Leads'],['all','All Cases'],['analytics','Analytics']].map(([k,l])=>(
            <button key={k} onClick={()=>router.push('/dashboard/coadmin?tab='+k,undefined,{shallow:true})}
              className={'pb-2 px-2 text-sm font-semibold border-b-2 whitespace-nowrap '+(tab===k?'border-blue-600 text-blue-600':'border-transparent text-gray-500')}>{l}</button>
          ))}
        </div>
        {loading ? <div className="flex justify-center py-10"><Spinner /></div> : (
          <>
            {tab==='hotleads' && (
              hotLeads.length===0 ? <EmptyState icon="fire" message="No hot leads right now." /> :
              <div className="space-y-3">{hotLeads.map((c)=>(
                <div key={c.id} className="dash-card">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-gray-900">#{c.case_number}</span>
                        <StageBadge stage={c.stage}/><PriorityBadge priority={c.priority}/>
                      </div>
                      <div className="text-sm font-medium text-gray-800 mt-1">{c.customers?.name}</div>
                      <div className="text-sm"><a href={"tel:"+c.customers?.phone} className="text-blue-600 hover:underline">{c.customers?.phone}</a>
                        <span className="text-gray-400 mx-1">·</span><span className="text-gray-500">{c.loan_type?.replace(/_/g,' ')} · {formatAmount(c.loan_amount_required)}</span></div>
                      <div className="text-xs text-gray-400 mt-1">Advisor: {c.employees?.name||'Unassigned'} · {timeAgo(c.last_activity_at)}</div>
                    </div>
                    <div className="flex flex-col gap-2">
                      <button onClick={()=>setOfferCase(c)} className="btn-primary text-xs py-1.5">+ Bank Offer</button>
                      <button onClick={()=>setPickupCase(c)} className="btn-secondary text-xs py-1.5">Schedule Pickup</button>
                    </div>
                  </div>
                </div>
              ))}</div>
            )}
            {tab==='all' && (
              <div className="dash-card overflow-x-auto">
                {cases.length===0 ? <EmptyState icon="folder" message="No active cases."/> : (
                <table className="sl-table"><thead><tr><th>Case</th><th>Customer</th><th>Stage</th><th>Priority</th><th>Advisor</th><th>Actions</th></tr></thead>
                <tbody>{cases.map((c)=>(
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold text-sm text-blue-700">#{c.case_number}</td>
                    <td className="px-4 py-3"><div className="font-medium text-sm">{c.customers?.name}</div><div className="text-xs text-gray-400">{c.customers?.phone}</div></td>
                    <td className="px-4 py-3"><StageBadge stage={c.stage}/></td>
                    <td className="px-4 py-3"><PriorityBadge priority={c.priority}/></td>
                    <td className="px-4 py-3 text-sm">{c.employees?.name||'—'}</td>
                    <td className="px-4 py-3 space-x-2">
                      <button onClick={()=>setOfferCase(c)} className="text-xs text-blue-600 hover:underline">+ Offer</button>
                      <button onClick={()=>setPickupCase(c)} className="text-xs text-green-600 hover:underline">Pickup</button>
                    </td>
                  </tr>
                ))}</tbody></table>)}
              </div>
            )}
            {tab==='analytics' && (
              <div className="dash-card text-center text-gray-500 py-10">Analytics view - see Admin dashboard for full analytics.</div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
