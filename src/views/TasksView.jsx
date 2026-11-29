import React, { useState, useEffect } from "react";
import {
  Workflow,
  Clock,
  Play,
  Trash2,
  Plus,
  RefreshCw,
  CheckCircle2,
  Calendar,
  AlertCircle
} from "lucide-react";

export default function TasksView({ auth, api, notify }) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTask, setNewTask] = useState({
    task_description: "",
    time_expression: "in 30 minutes",
    repeat_interval: ""
  });

  const fetchTasks = async () => {
    if (!auth.token) return;
    setLoading(true);
    try {
      const res = await api.listScheduledTasks(auth);
      setTasks(Array.isArray(res) ? res : (res?.tasks || []));
    } catch (err) {
      // Catch
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [auth]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!newTask.task_description) return;
    try {
      await api.createScheduledTask(
        auth,
        newTask.task_description,
        newTask.time_expression || "in 1 hour",
        newTask.repeat_interval || null
      );
      notify?.(`Scheduled reminder '${newTask.task_description}' created.`);
      setShowAddModal(false);
      setNewTask({
        task_description: "",
        time_expression: "in 30 minutes",
        repeat_interval: ""
      });
      fetchTasks();
    } catch (err) {
      notify?.(`Task creation failed: ${err.message}`, "error");
    }
  };

  const handleDeleteTask = async (taskId) => {
    try {
      await api.deleteScheduledTask(auth, taskId);
      notify?.(`Task '${taskId}' deleted.`);
      fetchTasks();
    } catch (err) {
      notify?.(`Delete failed: ${err.message}`, "error");
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
            <Workflow size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              TASK SCHEDULER & CRON AUTOMATION
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Persistent scheduled operations, recurring health probes, and autonomous workflow jobs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-['Orbitron'] text-xs font-bold flex items-center gap-1.5 transition shadow-lg"
          >
            <Plus size={14} /> NEW SCHEDULED TASK
          </button>
          <button
            onClick={fetchTasks}
            disabled={loading}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg text-xs transition"
          >
            <RefreshCw size={13} className={loading ? "animate-spin text-purple-400" : ""} />
          </button>
        </div>
      </div>

      {/* Task List Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {tasks.map((task, idx) => (
          <div
            key={task.task_id || task.id || idx}
            className="p-4 bg-slate-900/70 border border-slate-800 hover:border-purple-500/40 rounded-xl shadow-lg flex flex-col justify-between transition"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-[10px] font-['Orbitron'] px-2 py-0.5 rounded font-semibold uppercase ${
                  task.is_completed ? "bg-slate-800 text-slate-500" : "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                }`}>
                  {task.is_completed ? "COMPLETED" : (task.repeat_interval ? "RECURRING" : "ONE-SHOT")}
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  {task.repeat_interval || "One-off"}
                </span>
              </div>

              <h3 className="font-['Orbitron'] text-sm font-semibold text-white tracking-wider">
                {task.task_description || task.name || task.title || `Task #${idx + 1}`}
              </h3>
              <p className="font-['Rajdhani'] text-xs text-slate-400 mt-1">
                ID: <span className="font-mono text-cyan-300 text-[10px]">{task.task_id}</span>
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between">
              <span className="text-[10px] font-['Orbitron'] text-slate-400 flex items-center gap-1">
                <Clock size={11} className="text-purple-400" />
                {task.trigger_time ? (typeof task.trigger_time === "number" ? new Date(task.trigger_time * 1000).toLocaleString() : task.trigger_time) : "PENDING"}
              </span>
              <button
                onClick={() => handleDeleteTask(task.task_id || task.id)}
                className="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition"
                title="Delete Scheduled Task"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}

        {tasks.length === 0 && (
          <div className="col-span-full py-16 text-center text-xs font-['Rajdhani'] text-slate-500 flex flex-col items-center justify-center">
            <Workflow size={32} className="text-slate-700 mb-2" />
            <span>No recurring tasks registered. Click "NEW SCHEDULED TASK" to create an automated job.</span>
          </div>
        )}
      </div>

      {/* Add Task Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-purple-500/60 rounded-xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="font-['Orbitron'] text-sm font-bold text-purple-400 mb-3 flex items-center gap-2">
              <Plus size={16} /> CONFIGURE SCHEDULED REMINDER
            </h3>

            <form onSubmit={handleCreateTask} className="space-y-3.5 text-xs font-['Rajdhani']">
              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  TASK DESCRIPTION
                </label>
                <input
                  type="text"
                  placeholder="e.g. Inspect telemetry buffer or recharge rover battery"
                  value={newTask.task_description}
                  onChange={(e) => setNewTask({ ...newTask, task_description: e.target.value })}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-['Rajdhani'] text-xs focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  WHEN / TIME EXPRESSION (NATURAL LANGUAGE OR ISO)
                </label>
                <input
                  type="text"
                  placeholder="e.g. in 30 minutes, tomorrow at 9am, or 2026-11-08 10:00:00"
                  value={newTask.time_expression}
                  onChange={(e) => setNewTask({ ...newTask, time_expression: e.target.value })}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-xs focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  REPEAT INTERVAL (OPTIONAL)
                </label>
                <input
                  type="text"
                  placeholder="e.g. daily, every 2 hours, or leave blank for one-time"
                  value={newTask.repeat_interval}
                  onChange={(e) => setNewTask({ ...newTask, repeat_interval: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-xs focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold font-['Orbitron'] text-xs rounded-lg transition"
                >
                  SAVE & ARMED
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-400 hover:text-white rounded-lg text-xs font-['Orbitron']"
                >
                  CANCEL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

