import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { StageBadge, PriorityBadge, Spinner, LoadingPage, EmptyState, Modal, ToastContainer, StatCard, ConfirmDialog, toast, formatAmount, timeAgo } from '../../../components/shared/UI';
import { useSession, useApi } from '../../../lib/hooks';

function OverviewTab() {
  const api = useApi();
  const [stats, setStats] = useState(null);
  useEffect(() => { api('/api/admin?action=analytics').then(setStats).catch(console.error); }, []);
  if (!stats) return <div className="flex justify-center py-10"><Spinner /></div>;
  const { summary, byStage } = stats;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <StatCard icon="folder" label="Total Cases"     value={summary.totalCases}     color="blue"   />
        <StatCard icon="flash"  label="Active"          value={summary.activeCases}    color="orange" />
        <StatCard icon="money"  label="Disbursed"       value={summary.disbursed}      color="green"  />
        <StatCard icon="x"      label="Lost"            value={summary.lost}           color="red"    />
        <StatCard icon="users"  label="Total Customers" value={summary.totalCustomers} color="purple" />
      </div>
      <div className="dash-card">
        <h3 className="font-bold text-gray-900 mb-4">Pipeline by Stage</h3>
        <div className="space-y-2">
          {Object.entries(byStage).sort((a,b)=>b[1]-a[1]).map(([stage,count])=>(
            <div key={stage} className="flex items-center gap-3">
              <div className="w-44 text-xs text-gray-600 truncate capitalize">{stage.replace(/_/g,' ')}</div>
              <div className="flex-1 bg-gray-100 rounded-full h-2.5">
                <div className="bg-blue-500 h-2.5 rounded-full" style={{width:`${Math.max(2,Math.min(100,(count/(summary.totalCases||1))*100))}%`}} />
              </div>
              <div className="w-8 text-xs font-bold text-gray-700 text-right">{count}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AllCasesTab() {
  const api = useApi();
  const [cases,setCases]=useState([]);const [loading,setLoading]=useState(true);
  const [search,setSearch]=useState('');const [stage,setStage]=useState('');
  const [page,setPage]=useState(1);const [total,setTotal]=useState(0);const [pages,setPages]=useState(1);
  const [archived,setArchived]=useState(false);
  const load = useCallback(()=>{
    setLoading(true);
    const p=new URLSearchParams({page,limit:'20',is_archived:archived?'true':'false'});
    if(search)p.set('search',search);if(stage)p.set('stage',stage);
    api('/api/cases?'+p).then((d)=>{setCases(d?.cases||[]);setTotal(d?.total||0);setPages(d?.pages||1);}).catch(console.error).finally(()=>setLoading(false));
  },[page,search,stage,archived]);
  useEffect(()=>{load();},[load]);
  const STAGES=['inquiry_submitted','advisor_assigned','details_collection','hot_lead','bank_matching','offers_ready','doc_collection_scheduled','docs_collected','processing','sanctioned','disbursed','lost'];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <input className="sl-input w-64" placeholder="Search..." value={search} onChange={(e)=>{setSearch(e.target.value);setPage(1);}}/>
        <select className="sl-select w-44" value={stage} onChange={(e)=>{setStage(e.target.value);setPage(1);}}>
          <option value="">All Stages</option>
          {STAGES.map((s)=><option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
        </select>
        <label className="flex items-center gap-1 text-sm cursor-pointer"><input type="checkbox" checked={archived} onChange={(e)=>{setArchived(e.target.checked);setPage(1);}}/> Archived</label>
        <button onClick={()=>{window.location.href='/api/cases?export=csv&is_archived='+archived;}} className="btn-secondary text-xs">Export CSV</button>
        <span className="text-sm text-gray-500 ml-auto">{total} cases</span>
      </div>
      {loading?<div className="flex justify-center py-10"><Spinner/></div>:(
        <div className="dash-card overflow-x-auto p-0">
          <table className="sl-table"><thead><tr><th>Case</th><th>Customer</th><th>Loan</th><th>Stage</th><th>Priority</th><th>Advisor</th><th>Last Active</th></tr></thead>
          <tbody>{cases.map((c)=>(
            <tr key={c.id}>
              <td className="px-4 py-3 font-semibold text-sm text-blue-700">#{c.case_number}</td>
              <td className="px-4 py-3"><div className="font-medium text-sm">{c.customers?.name||'—'}</div><a href={"tel:"+c.customers?.phone} className="text-xs text-blue-600 hover:underline">{c.customers?.phone}</a></td>
              <td className="px-4 py-3 text-xs"><div>{c.loan_type?.replace(/_/g,' ')}</div><div className="font-semibold">{formatAmount(c.loan_amount_required)}</div></td>
              <td className="px-4 py-3"><StageBadge stage={c.stage}/></td>
              <td className="px-4 py-3"><PriorityBadge priority={c.priority}/></td>
              <td className="px-4 py-3 text-sm">{c.employees?.name||'—'}</td>
              <td className="px-4 py-3 text-xs text-gray-400">{timeAgo(c.last_activity_at)}</td>
            </tr>
          ))}</tbody></table>
          {!cases.length&&<EmptyState icon="folder" message="No cases found."/>}
        </div>
      )}
      {pages>1&&<div className="flex items-center justify-center gap-2">
        <button onClick={()=>setPage((p)=>Math.max(1,p-1))} disabled={page<=1} className="btn-secondary text-xs">Prev</button>
        <span className="text-sm text-gray-500">Page {page}/{pages}</span>
        <button onClick={()=>setPage((p)=>Math.min(pages,p+1))} disabled={page>=pages} className="btn-secondary text-xs">Next</button>
      </div>}
    </div>
  );
}

function UserManagementTab({ userType }) {
  const api = useApi();
  const [users,setUsers]=useState([]);const [loading,setLoading]=useState(true);
  const [adding,setAdding]=useState(false);const [form,setForm]=useState({name:'',phone:'',designation:''});
  const [saving,setSaving]=useState(false);const [confirm,setConfirm]=useState(null);
  const load = ()=>{
    setLoading(true);
    const ep=userType==='employees'?'/api/employees?active_only=false':userType==='docboys'?'/api/docboys?active_only=false':'/api/admin?action=all-users';
    api(ep).then((d)=>{
      if(userType==='coadmins'&&d?.coadmins)setUsers(d.coadmins);
      else setUsers(Array.isArray(d)?d:[]);
    }).catch(console.error).finally(()=>setLoading(false));
  };
  useEffect(()=>{load();},[userType]);
  const addUser=async()=>{
    if(!form.name||!form.phone){toast('Name and phone required','error');return;}
    setSaving(true);
    try{
      const role=userType==='employees'?'employee':userType==='docboys'?'docboy':'coadmin';
      await api('/api/admin?action=add-user',{method:'POST',body:JSON.stringify({role,...form})});
      toast('User added!');setAdding(false);setForm({name:'',phone:'',designation:''});load();
    }catch(err){toast(err.message,'error');}finally{setSaving(false);}
  };
  const toggleActive=async(user)=>{
    const ep=userType==='employees'?'/api/employees':'/api/docboys';
    try{await api(ep,{method:'PATCH',body:JSON.stringify({id:user.id,is_active:!user.is_active})});toast(user.is_active?'Deactivated':'Reactivated');load();}
    catch(err){toast(err.message,'error');}setConfirm(null);
  };
  const label=userType==='employees'?'Employee':userType==='docboys'?'Doc Boy':'Co-Admin';
  return (
    <div className="space-y-4">
      {confirm&&<ConfirmDialog title="Confirm" message={(confirm.is_active?'Deactivate ':'Reactivate ')+confirm.name+'?'} onConfirm={()=>toggleActive(confirm)} onCancel={()=>setConfirm(null)} danger={confirm.is_active}/>}
      <div className="flex justify-between items-center">
        <h3 className="font-bold text-gray-900">{label}s ({users.length})</h3>
        <button onClick={()=>setAdding(true)} className="btn-primary text-xs">+ Add {label}</button>
      </div>
      {adding&&(
        <div className="dash-card bg-blue-50 border-blue-200 space-y-3">
          <h4 className="font-semibold text-sm text-blue-800">New {label}</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input className="sl-input" placeholder="Full Name *" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/>
            <input className="sl-input" placeholder="10-digit Phone *" value={form.phone} onChange={(e)=>setForm({...form,phone:e.target.value})} maxLength={10}/>
            <input className="sl-input" placeholder="Designation" value={form.designation} onChange={(e)=>setForm({...form,designation:e.target.value})}/>
          </div>
          <div className="flex gap-2">
            <button onClick={()=>{setAdding(false);setForm({name:'',phone:'',designation:''}); }} className="btn-secondary">Cancel</button>
            <button onClick={addUser} disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:'Add '+label}</button>
          </div>
        </div>
      )}
      {loading?<div className="flex justify-center py-8"><Spinner/></div>:(
        <div className="dash-card overflow-x-auto p-0">
          <table className="sl-table"><thead><tr><th>Name</th><th>Phone</th><th>Designation</th><th>Status</th><th>Added</th><th>Action</th></tr></thead>
          <tbody>{users.map((u)=>(
            <tr key={u.id}>
              <td className="px-4 py-3 font-medium text-sm">{u.name}</td>
              <td className="px-4 py-3 text-sm">{u.phone}</td>
              <td className="px-4 py-3 text-sm text-gray-500">{u.designation||'—'}</td>
              <td className="px-4 py-3"><span className={'text-xs px-2 py-0.5 rounded-full font-medium '+(u.is_active?'bg-green-100 text-green-700':'bg-gray-100 text-gray-500')}>{u.is_active?'Active':'Inactive'}</span></td>
              <td className="px-4 py-3 text-xs text-gray-400">{new Date(u.created_at).toLocaleDateString('en-IN')}</td>
              <td className="px-4 py-3">{userType!=='coadmins'&&<button onClick={()=>setConfirm(u)} className={'text-xs font-medium hover:underline '+(u.is_active?'text-red-500':'text-green-600')}>{u.is_active?'Deactivate':'Reactivate'}</button>}</td>
            </tr>
          ))}</tbody></table>
          {!users.length&&<EmptyState icon="users" message={"No "+label.toLowerCase()+"s found."}/>}
        </div>
      )}
    </div>
  );
}

function SessionsTab() {
  const api = useApi();
  const [sessions,setSessions]=useState([]);const [loading,setLoading]=useState(true);const [confirm,setConfirm]=useState(null);
  const load=()=>{setLoading(true);api('/api/admin?action=sessions').then((d)=>setSessions(Array.isArray(d)?d:[])).catch(console.error).finally(()=>setLoading(false));};
  useEffect(()=>{load();const t=setInterval(load,30000);return()=>clearInterval(t);},[]);
  const forceLogout=async(s)=>{
    try{await api('/api/admin?action=force-logout',{method:'POST',body:JSON.stringify({jti:s.jwt_jti,expires_at:s.expires_at})});toast('Session terminated');load();}
    catch(err){toast(err.message,'error');}setConfirm(null);
  };
  const RC={admin:'bg-red-100 text-red-700',coadmin:'bg-purple-100 text-purple-700',employee:'bg-blue-100 text-blue-700',docboy:'bg-teal-100 text-teal-700',customer:'bg-gray-100 text-gray-600'};
  return (
    <div className="space-y-4">
      {confirm&&<ConfirmDialog title="Force Logout" message={"Terminate session for "+confirm.user_name+"?"} onConfirm={()=>forceLogout(confirm)} onCancel={()=>setConfirm(null)} danger/>}
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-gray-900">Live Sessions ({sessions.length})</h3>
        <button onClick={load} className="btn-secondary text-xs">Refresh</button>
      </div>
      {loading?<div className="flex justify-center py-8"><Spinner/></div>:sessions.length===0?<EmptyState icon="lock" message="No active sessions."/>:(
        <div className="dash-card overflow-x-auto p-0">
          <table className="sl-table"><thead><tr><th>User</th><th>Role</th><th>IP</th><th>Logged In</th><th>Last Active</th><th>Action</th></tr></thead>
          <tbody>{sessions.map((s)=>(
            <tr key={s.id}>
              <td className="px-4 py-3"><div className="font-medium text-sm">{s.user_name}</div><div className="text-xs text-gray-400">{s.user_phone}</div></td>
              <td className="px-4 py-3"><span className={'text-xs px-2 py-0.5 rounded-full font-semibold '+(RC[s.user_role]||'bg-gray-100 text-gray-600')}>{s.user_role}</span></td>
              <td className="px-4 py-3 text-xs font-mono text-gray-500">{s.ip_address||'—'}</td>
              <td className="px-4 py-3 text-xs text-gray-400">{timeAgo(s.logged_in_at)}</td>
              <td className="px-4 py-3 text-xs text-gray-400">{timeAgo(s.last_active_at)}</td>
              <td className="px-4 py-3"><button onClick={()=>setConfirm(s)} className="text-xs text-red-500 hover:underline font-medium">Force Logout</button></td>
            </tr>
          ))}</tbody></table>
        </div>
      )}
    </div>
  );
}

function CMSTab() {
  const api=useApi();const [content,setContent]=useState({});const [loading,setLoading]=useState(true);
  const [edits,setEdits]=useState({});const [saving,setSaving]=useState(false);const [section,setSection]=useState('hero');
  useEffect(()=>{api('/api/cms').then((d)=>{setContent(d||{});}).catch(console.error).finally(()=>setLoading(false));}, []);
  const sections=[...new Set(Object.keys(content))];
  const save=async()=>{
    const keys=Object.keys(edits);if(!keys.length){toast('No changes','error');return;}
    setSaving(true);
    try{
      await api('/api/cms',{method:'PATCH',body:JSON.stringify({updates:keys.map((k)=>({section,field_key:k,field_value:edits[k]}))})});
      setContent((prev)=>({...prev,[section]:{...prev[section],...edits}}));setEdits({});toast('Saved!');
    }catch(err){toast(err.message,'error');}finally{setSaving(false);}
  };
  if(loading)return <div className="flex justify-center py-10"><Spinner/></div>;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-bold text-gray-900">Website Content Manager</h3>
        <button onClick={save} disabled={saving||!Object.keys(edits).length} className="btn-primary text-xs">{saving?<Spinner size="sm"/>:'Save Changes'+(Object.keys(edits).length?' ('+Object.keys(edits).length+')':'')}</button>
      </div>
      <div className="flex gap-2 flex-wrap">
        {sections.map((s)=><button key={s} onClick={()=>{setSection(s);setEdits({});}} className={'text-xs px-3 py-1.5 rounded-full font-medium '+(section===s?'bg-blue-600 text-white':'bg-gray-100 text-gray-600 hover:bg-gray-200')}>{s}</button>)}
      </div>
      <div className="dash-card space-y-3">
        {Object.entries(content[section]||{}).map(([key,value])=>(
          <div key={key} className="grid grid-cols-3 gap-3 items-start py-2 border-b border-gray-100 last:border-0">
            <div className="text-xs font-semibold text-gray-600 uppercase tracking-wide pt-2">{key.replace(/_/g,' ')}</div>
            <div className="col-span-2">
              {String(value||'').length>60
                ?<textarea className="sl-input h-16 resize-none" value={edits[key]!==undefined?edits[key]:(value||'')} onChange={(e)=>setEdits({...edits,[key]:e.target.value})}/>
                :<input className={'sl-input '+(edits[key]!==undefined?'ring-2 ring-blue-300':'')} value={edits[key]!==undefined?edits[key]:(value||'')} onChange={(e)=>setEdits({...edits,[key]:e.target.value})}/>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ConfigTab() {
  const api=useApi();const [configs,setConfigs]=useState([]);const [loading,setLoading]=useState(true);
  const [editing,setEditing]=useState(null);const [newVal,setNewVal]=useState('');const [saving,setSaving]=useState(false);
  useEffect(()=>{api('/api/admin?action=config').then((d)=>setConfigs(Array.isArray(d)?d:[])).catch(console.error).finally(()=>setLoading(false));}, []);
  const save=async(key)=>{setSaving(true);try{await api('/api/admin?action=update-config',{method:'POST',body:JSON.stringify({config_key:key,config_value:newVal})});setConfigs((p)=>p.map((c)=>c.config_key===key?{...c,config_value:c.is_encrypted?'........':newVal}:c));setEditing(null);toast('Saved!');}catch(err){toast(err.message,'error');}finally{setSaving(false);};};
  if(loading)return <div className="flex justify-center py-10"><Spinner/></div>;
  return (
    <div className="space-y-4">
      <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-xs text-yellow-800">WARNING: API keys stored here. Rotate regularly. Never share this screen.</div>
      <div className="dash-card space-y-2">
        {configs.map((c)=>(
          <div key={c.config_key} className="flex items-center gap-3 py-2 border-b border-gray-100 last:border-0">
            <div className="flex-1 min-w-0"><div className="text-sm font-semibold font-mono text-gray-800">{c.config_key}</div>{c.description&&<div className="text-xs text-gray-400">{c.description}</div>}</div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {editing===c.config_key?(
                <><input className="sl-input w-44 text-xs" type={c.is_encrypted?'password':'text'} value={newVal} onChange={(e)=>setNewVal(e.target.value)} autoFocus/>
                <button onClick={()=>save(c.config_key)} disabled={saving} className="btn-primary text-xs py-1">{saving?<Spinner size="sm"/>:'Save'}</button>
                <button onClick={()=>setEditing(null)} className="btn-secondary text-xs py-1">X</button></>
              ):(
                <><span className="text-xs font-mono text-gray-600 max-w-[100px] truncate">{c.config_value||'—'}</span>
                <button onClick={()=>{setEditing(c.config_key);setNewVal('');}} className="text-xs text-blue-600 hover:underline">Edit</button></>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AuditTab() {
  const api=useApi();const [entries,setEntries]=useState([]);const [loading,setLoading]=useState(true);const [page,setPage]=useState(1);const [pages,setPages]=useState(1);
  useEffect(()=>{setLoading(true);api('/api/admin?action=audit&page='+page).then((d)=>{setEntries(d?.entries||[]);setPages(d?.pages||1);}).catch(console.error).finally(()=>setLoading(false));},[page]);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h3 className="font-bold text-gray-900">Audit Log</h3><span className="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded">append-only</span></div>
      {loading?<div className="flex justify-center py-8"><Spinner/></div>:(
        <div className="dash-card overflow-x-auto p-0">
          <table className="sl-table"><thead><tr><th>Time</th><th>Action</th><th>By</th><th>Role</th><th>Notes</th></tr></thead>
          <tbody>{entries.map((e)=>(
            <tr key={e.id}>
              <td className="px-4 py-2 text-xs text-gray-400 whitespace-nowrap">{new Date(e.created_at).toLocaleString('en-IN')}</td>
              <td className="px-4 py-2"><span className="text-xs font-mono bg-gray-100 px-1.5 py-0.5 rounded">{e.action}</span></td>
              <td className="px-4 py-2 text-sm">{e.performed_by_name||'—'}</td>
              <td className="px-4 py-2 text-xs text-gray-500">{e.performed_by_role||'—'}</td>
              <td className="px-4 py-2 text-xs text-gray-500 max-w-xs truncate">{e.notes||'—'}</td>
            </tr>
          ))}</tbody></table>
          {!entries.length&&<EmptyState icon="scroll" message="No audit entries."/>}
        </div>
      )}
      {pages>1&&<div className="flex items-center justify-center gap-2">
        <button onClick={()=>setPage((p)=>Math.max(1,p-1))} disabled={page<=1} className="btn-secondary text-xs">Prev</button>
        <span className="text-sm text-gray-500">Page {page}/{pages}</span>
        <button onClick={()=>setPage((p)=>Math.min(pages,p+1))} disabled={page>=pages} className="btn-secondary text-xs">Next</button>
      </div>}
    </div>
  );
}

export default function AdminDashboard() {
  const session=useSession();const router=useRouter();const tab=router.query.tab||'overview';
  if(!session)return <LoadingPage/>;
  const tabs=[['overview','Overview'],['cases','All Cases'],['employees','Employees'],['docboys','Doc Boys'],['coadmins','Co-Admins'],['sessions','Sessions'],['cms','CMS'],['config','Config'],['audit','Audit']];
  return (
    <DashboardLayout session={session}>
      <ToastContainer/>
      <div className="space-y-5">
        <div><h2 className="text-xl font-bold text-gray-900">Admin Control Panel</h2><p className="text-sm text-gray-500">Full system oversight and management.</p></div>
        <div className="flex gap-1 border-b border-gray-200 overflow-x-auto">
          {tabs.map(([k,l])=>(
            <button key={k} onClick={()=>router.push('/dashboard/admin?tab='+k,undefined,{shallow:true})}
              className={'pb-2 px-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors '+(tab===k?'border-blue-600 text-blue-600':'border-transparent text-gray-500 hover:text-gray-800')}>
              {l}
            </button>
          ))}
        </div>
        <div>
          {tab==='overview'  && <OverviewTab/>}
          {tab==='cases'     && <AllCasesTab/>}
          {tab==='employees' && <UserManagementTab userType="employees"/>}
          {tab==='docboys'   && <UserManagementTab userType="docboys"/>}
          {tab==='coadmins'  && <UserManagementTab userType="coadmins"/>}
          {tab==='sessions'  && <SessionsTab/>}
          {tab==='cms'       && <CMSTab/>}
          {tab==='config'    && <ConfigTab/>}
          {tab==='audit'     && <AuditTab/>}
        </div>
      </div>
    </DashboardLayout>
  );
}
