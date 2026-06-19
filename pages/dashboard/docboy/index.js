import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { Spinner, LoadingPage, EmptyState, ToastContainer, StatCard, toast, timeAgo } from '../../../components/shared/UI';
import { useSession, useApi } from '../../../lib/hooks';

const TIME_SLOT_LABELS = {
  morning:   'Morning (9AM-12PM)',
  afternoon: 'Afternoon (12PM-4PM)',
  evening:   'Evening (4PM-8PM)',
};

function TaskCard({ task, onMarkCollected, loading }) {
  const todayStr = new Date().toISOString().split('T')[0];
  const isToday  = task.collection_date === todayStr;
  const isPast   = task.collection_date < todayStr;
  return (
    <div className={`dash-card border-l-4 ${task.is_collected ? 'border-l-green-400 opacity-70' : isToday ? 'border-l-blue-500' : isPast ? 'border-l-red-400' : 'border-l-gray-300'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0 space-y-1.5 text-sm">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-gray-900">#{task.cases?.case_number}</span>
            {isToday  && !task.is_collected && <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-semibold">TODAY</span>}
            {isPast   && !task.is_collected && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-semibold">OVERDUE</span>}
            {task.is_collected && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">COLLECTED</span>}
          </div>
          <div className="flex items-center gap-2"><span className="text-gray-400">person</span><span className="font-medium">{task.cases?.customers?.name || 'Customer'}</span></div>
          <div className="flex items-center gap-2"><span className="text-gray-400">phone</span>
            <a href={`tel:${task.cases?.customers?.phone}`} className="text-blue-600 hover:underline font-medium">{task.cases?.customers?.phone}</a>
          </div>
          <div className="flex items-start gap-2"><span className="text-gray-400">location</span><span className="text-gray-700">{task.collection_address}</span></div>
          <div className="flex items-center gap-2"><span className="text-gray-400">calendar</span>
            <span className="text-gray-700">
              {new Date(task.collection_date + 'T00:00:00').toLocaleDateString('en-IN', { weekday:'short', day:'numeric', month:'short' })}
              {' - '}{TIME_SLOT_LABELS[task.time_slot]}
            </span>
          </div>
          {task.notes && <div className="text-xs text-gray-500 bg-gray-50 rounded px-2 py-1">Note: {task.notes}</div>}
        </div>
        {!task.is_collected && (
          <button onClick={() => onMarkCollected(task.id)} disabled={loading} className="btn-success flex-shrink-0 text-xs">
            {loading ? <Spinner size="sm"/> : 'Mark Collected'}
          </button>
        )}
      </div>
      {task.is_collected && task.collected_at && (
        <p className="text-xs text-green-600 font-medium mt-2">Collected {timeAgo(task.collected_at)}</p>
      )}
    </div>
  );
}

export default function DocBoyDashboard() {
  const session  = useSession();
  const api      = useApi();
  const router   = useRouter();
  const tab      = router.query.tab || 'upcoming';
  const [tasks,   setTasks]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(null);

  const load = () => {
    setLoading(true);
    api('/api/collection-tasks?upcoming=true')
      .then((d) => setTasks(Array.isArray(d) ? d : []))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { if (session) load(); }, [session]);

  const markCollected = async (taskId) => {
    setMarking(taskId);
    try {
      await api('/api/collection-tasks', { method:'PATCH', body: JSON.stringify({ task_id: taskId, is_collected: true }) });
      toast('Marked as collected!');
      load();
    } catch (err) { toast(err.message, 'error'); }
    finally { setMarking(null); }
  };

  if (!session) return <LoadingPage />;

  const todayStr  = new Date().toISOString().split('T')[0];
  const todayT    = tasks.filter((t) => t.collection_date === todayStr && !t.is_collected);
  const overdue   = tasks.filter((t) => t.collection_date < todayStr  && !t.is_collected);
  const upcoming  = tasks.filter((t) => t.collection_date > todayStr  && !t.is_collected);
  const completed = tasks.filter((t) => t.is_collected);
  const display   = tab === 'completed' ? completed : [...overdue, ...todayT, ...upcoming];

  return (
    <DashboardLayout session={session}>
      <ToastContainer />
      <div className="space-y-5 max-w-2xl mx-auto">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Hey {session.name}!</h2>
          <p className="text-sm text-gray-500">Your document pickup schedule.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StatCard icon="📦" label="Today's Pickups" value={todayT.length}  color="blue" />
          <StatCard icon="warning" label="Overdue"   value={overdue.length}  color="red" />
          <StatCard icon="calendar" label="Upcoming" value={upcoming.length} color="orange" />
          <StatCard icon="check"   label="Completed" value={completed.length} color="green" />
        </div>
        {overdue.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700 font-medium">
            {overdue.length} overdue pickup(s) - please contact your supervisor.
          </div>
        )}
        {todayT.length > 0 && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-sm text-blue-700 font-medium">
            {todayT.length} pickup(s) scheduled for today.
          </div>
        )}
        <div className="flex gap-3 border-b border-gray-200">
          {[['upcoming',`Pending (${display.length})`],['completed',`Done (${completed.length})`]].map(([k,l])=>(
            <button key={k} onClick={()=>router.push(`/dashboard/docboy?tab=${k}`,undefined,{shallow:true})}
              className={`pb-2 px-1 text-sm font-semibold border-b-2 ${tab===k?'border-blue-600 text-blue-600':'border-transparent text-gray-500'}`}>
              {l}
            </button>
          ))}
        </div>
        {loading ? <div className="flex justify-center py-10"><Spinner /></div>
          : display.length === 0 ? <EmptyState icon={tab==='completed'?'check':'box'} message={tab==='completed'?'No completed pickups yet.':'No pending pickups!'} />
          : <div className="space-y-3">{display.map((t)=><TaskCard key={t.id} task={t} onMarkCollected={markCollected} loading={marking===t.id}/>)}</div>}
        <div className="dash-card bg-gray-50 text-center text-xs text-gray-500">
          Need help? Call <a href="tel:+919650062354" className="text-blue-600 font-semibold">+91 96500 62354</a>
        </div>
      </div>
    </DashboardLayout>
  );
}
