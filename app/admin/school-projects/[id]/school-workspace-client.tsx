'use client';

import React, { useState, useRef } from 'react';
import { useMobileBackOverlay, useMobileBackState } from '@/hooks/use-mobile-back-nav';
import Link from 'next/link';
import {
  addSchoolStudentAction,
  assignStudentsBranchAction,
  markStudentDoneAction,
  flagStudentReturnAction,
  resolveStudentReturnAction,
  updateSchoolStudentAction,
} from '../actions';

interface Student {
  id: string;
  student_name: string;
  sets_count: number;
  kafada: number;
  hannu: number;
  riga: number;
  wando: number;
  assigned_child_shop_id: string | null;
  status: 'PENDING' | 'DONE' | 'RETURNED';
  return_reason: string | null;
  created_at: string;
}


export function parseStudentName(rawName: string) {
  if (!rawName) return { cleanName: '', isBig: false };
  const isBig = /\[BIG\]/i.test(rawName);
  const cleanName = rawName.replace(/\[BIG\]/gi, '').replace(/\[\s*\]/g, '').trim();
  return { cleanName, isBig };
}

export default function SchoolWorkspaceClient({
  project,
  initialStudents,
  availableShops,
}: {
  project: any;
  initialStudents: Student[];
  availableShops: any[];
}) {
  const [students, setStudents] = useState<Student[]>(initialStudents);
  const [activeTab, setActiveTab] = useState<'ALL' | 'PENDING' | 'DONE' | 'RETURNED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [cuttingSort, setCuttingSort] = useState<'NONE' | 'RIGA_DESC' | 'WANDO_DESC'>('NONE');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetShopId, setTargetShopId] = useState('');
  const [loadingAction, setLoadingAction] = useState(false);

  // Edit Student Modal State
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  useMobileBackOverlay(Boolean(editingStudent), () => setEditingStudent(null), 'school-edit-modal');
  useMobileBackState(activeTab, setActiveTab, 'ALL', 'school-workspace-tab');
  const [editName, setEditName] = useState('');
  const [editSets, setEditSets] = useState(1);
  const [editKafada, setEditKafada] = useState('');
  const [editHannu, setEditHannu] = useState('');
  const [editRiga, setEditRiga] = useState('');
  const [editWando, setEditWando] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  const openEditModal = (st: Student) => {
    setEditingStudent(st);
    setEditName(st.student_name);
    setEditSets(st.sets_count || 1);
    setEditKafada(st.kafada ? String(st.kafada) : '');
    setEditHannu(st.hannu ? String(st.hannu) : '');
    setEditRiga(st.riga ? String(st.riga) : '');
    setEditWando(st.wando ? String(st.wando) : '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    if (!editName.trim() || !editKafada || !editHannu || !editRiga || !editWando) {
      alert('Please fill student name and all 4 measurements.');
      return;
    }

    setEditLoading(true);
    try {
      const res = await updateSchoolStudentAction({
        studentId: editingStudent.id,
        projectId: project.id,
        studentName: editName.trim(),
        setsCount: Number(editSets) || 1,
        kafada: Number(editKafada),
        hannu: Number(editHannu),
        riga: Number(editRiga),
        wando: Number(editWando),
      });

      if (!res.success) {
        alert(res.error || 'Failed to update student');
      } else {
        setStudents((prev) =>
          prev.map((s) =>
            s.id === editingStudent.id
              ? {
                  ...s,
                  student_name: editName.trim(),
                  sets_count: Number(editSets) || 2,
                  kafada: Number(editKafada),
                  hannu: Number(editHannu),
                  riga: Number(editRiga),
                  wando: Number(editWando),
                }
              : s
          )
        );
        setEditingStudent(null);
      }
    } catch (err: any) {
      alert(err?.message || 'Error updating student');
    } finally {
      setEditLoading(false);
    }
  };


  // Fast Intake State
  const [studentName, setStudentName] = useState('');
  const [setsCount, setSetsCount] = useState(1);
  const [isBig, setIsBig] = useState(false);
  const [kafada, setKafada] = useState('');
  const [hannu, setHannu] = useState('');
  const [riga, setRiga] = useState('');
  const [wando, setWando] = useState('');
  const [intakeLoading, setIntakeLoading] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const handleFastIntakeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim() || !kafada || !hannu || !riga || !wando) {
      alert('Please fill student name and all 4 measurements (Kafada, Hannu, Riga, Wando).');
      return;
    }

    const finalName = isBig ? `${studentName.trim()} [BIG]` : studentName.trim();
    setIntakeLoading(true);
    try {
      const res = await addSchoolStudentAction({
        projectId: project.id,
        studentName: finalName,
        setsCount,
        kafada: Number(kafada),
        hannu: Number(hannu),
        riga: Number(riga),
        wando: Number(wando),
      });

      if (res.success) {
        // Optimistically add to state
        setStudents((prev) => [
          {
            id: (res as any)?.student?.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString()),
            student_name: finalName,
            sets_count: setsCount,
            kafada: Number(kafada),
            hannu: Number(hannu),
            riga: Number(riga),
            wando: Number(wando),
            assigned_child_shop_id: null,
            status: 'PENDING',
            return_reason: null,
            created_at: new Date().toISOString(),
          },
          ...prev,
        ]);

        // Reset measurement fields and refocus name
        setStudentName('');
        setIsBig(false);
        setSetsCount(1);
        setIsBig(false);
        setKafada('');
        setHannu('');
        setRiga('');
        setWando('');
        nameInputRef.current?.focus();
      } else {
        alert(res.error || 'Failed to add student.');
      }
    } finally {
      setIntakeLoading(false);
    }
  };

  const handleMarkDone = async (studentId: string) => {
    setLoadingAction(true);
    try {
      const res = await markStudentDoneAction(studentId, project.id);
      if (res.success) {
        setStudents((prev) =>
          prev.map((s) => (s.id === studentId ? { ...s, status: 'DONE', return_reason: null } : s))
        );
      } else {
        alert(res.error || 'Error marking done');
      }
    } finally {
      setLoadingAction(false);
    }
  };

  const handleFlagReturn = async (studentId: string) => {
    const reason = window.prompt('Specify alteration / replacement needed (e.g. Wando length +1 inch):');
    if (!reason || !reason.trim()) return;

    setLoadingAction(true);
    try {
      const res = await flagStudentReturnAction(studentId, project.id, reason.trim());
      if (res.success) {
        setStudents((prev) =>
          prev.map((s) => (s.id === studentId ? { ...s, status: 'RETURNED', return_reason: reason.trim() } : s))
        );
      } else {
        alert(res.error || 'Error flagging return');
      }
    } finally {
      setLoadingAction(false);
    }
  };

  const handleResolveReturn = async (studentId: string) => {
    if (!window.confirm('Mark this alteration resolved and re-done? (This will log a secondary resolved entry into the manifest)')) return;

    setLoadingAction(true);
    try {
      const res = await resolveStudentReturnAction(studentId, project.id);
      if (res.success) {
        setStudents((prev) =>
          prev.map((s) => (s.id === studentId ? { ...s, status: 'DONE', return_reason: null } : s))
        );
      } else {
        alert(res.error || 'Error resolving return');
      }
    } finally {
      setLoadingAction(false);
    }
  };

  
  const [updatingStudentId, setUpdatingStudentId] = useState<string | null>(null);

  const handleSingleAssign = async (studentId: string, shopId: string) => {
    setUpdatingStudentId(studentId);
    try {
      const cleanShopId = shopId === "" ? null : shopId;
      const res = await assignStudentsBranchAction({
        projectId: project.id,
        studentIds: [studentId],
        shopId: cleanShopId,
      });

      if (res.success) {
        setStudents((prev) =>
          prev.map((s) =>
            s.id === studentId ? { ...s, assigned_child_shop_id: cleanShopId } : s
          )
        );
      } else {
        alert(res.error || 'Failed to update branch assignment');
      }
    } catch (err: any) {
      alert(err?.message || 'Network error updating branch');
    } finally {
      setUpdatingStudentId(null);
    }
  };

  const handleBatchAssign = async () => {
    if (!selectedIds.length) return;
    setLoadingAction(true);
    try {
      const res = await assignStudentsBranchAction({
        projectId: project.id,
        studentIds: selectedIds,
        shopId: targetShopId || null,
      });

      if (res.success) {
        setStudents((prev) =>
          prev.map((s) =>
            selectedIds.includes(s.id) ? { ...s, assigned_child_shop_id: targetShopId || null } : s
          )
        );
        setSelectedIds([]);
      } else {
        alert(res.error || 'Failed to assign branch');
      }
    } finally {
      setLoadingAction(false);
    }
  };

  const toggleSelectStudent = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const pendingList = students.filter((s) => s.status === 'PENDING');
  const doneList = students.filter((s) => s.status === 'DONE');
  const returnedList = students.filter((s) => s.status === 'RETURNED');

  let displayedList = (
      activeTab === 'ALL'
        ? students
        : activeTab === 'PENDING'
        ? pendingList
        : activeTab === 'DONE'
        ? doneList
        : returnedList
    ).filter((s) => s.student_name.toLowerCase().includes(searchQuery.toLowerCase()));

    if (activeTab === 'PENDING') {
      if (cuttingSort === 'RIGA_DESC') {
        displayedList = [...displayedList].sort((a, b) => (Number(b.riga) || 0) - (Number(a.riga) || 0));
      } else if (cuttingSort === 'WANDO_DESC') {
        displayedList = [...displayedList].sort((a, b) => (Number(b.wando) || 0) - (Number(a.wando) || 0));
      }
    }
    const filteredStudents = displayedList;

  return (
    <div className="space-y-8">
      
      {/* Project Header Bar */}
      <div className="p-6 rounded-2xl bg-[#181818] border border-neutral-800/80 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-neutral-400 font-medium text-[10px] uppercase">
              Project Contract
            </span>
            {project.contact_phone && (
              <span className="text-xs text-neutral-400 font-mono">{project.contact_phone}</span>
            )}
          </div>
          <h1 className="text-2xl font-medium tracking-tight text-[#ededed]">{project.school_name}</h1>
          <p className="text-xs text-neutral-400">
            Total Students: <strong className="text-[#ededed]">{students.length}</strong> • Total Sets:{' '}
            <strong className="text-neutral-400">
              {students.reduce((acc, curr) => acc + (curr.sets_count || 2), 0)} Sets
            </strong>
          </p>
        </div>

        <div className="flex items-center gap-4">
          {project.uniform_sample_image_url && (
            <div className="flex items-center gap-2 p-2 rounded-xl bg-[#121212] border border-neutral-800/80">
              <img
                src={project.uniform_sample_image_url}
                alt="Uniform Sample"
                className="w-14 h-14 object-cover rounded-lg border border-neutral-700/80"
              />
              <div className="text-left pr-2">
                <span className="text-[10px] font-medium text-neutral-400 block uppercase">Style Reference</span>
                <a
                  href={project.uniform_sample_image_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-neutral-400 hover:underline font-medium"
                >
                  View Large </a>
              </div>
            </div>
          )}

          <Link
            href={`/admin/school-projects/${project.id}/print`}
            target="_blank"
            className="px-4 py-2.5 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] text-[#ededed] font-medium text-xs border border-neutral-700/80 shadow-md transition"
          >
            Delivery Manifest
          </Link>
        </div>
      </div>

      {/* FAST FIELD INTAKE BAR (Rapid Keyboard Entry) */}
      <div className="p-5 rounded-2xl bg-amber-500/10 border border-neutral-700 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium tracking-tight uppercase tracking-wider text-neutral-400 flex items-center gap-2">
            <span></span> Quick On-Site Student Intake (Name + 4 Measurements)
          </h2>
          <span className="text-[10px] text-amber-200/80 font-mono">Press Tab to advance • Press Enter to save</span>
        </div>

        <form onSubmit={handleFastIntakeSubmit} className="grid grid-cols-2 sm:grid-cols-7 gap-3 items-end">
          <div className="col-span-2">
            <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Student Name *</label>
            <input
              ref={nameInputRef}
              type="text"
              required
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="e.g. Ibrahim Bello"
              className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] placeholder-slate-500 focus:outline-none focus:border-neutral-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Sets</label>
            <select
              value={setsCount}
              onChange={(e) => setSetsCount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none"
            >
              <option value={1}>1 Set</option>
              <option value={2}>2 Sets</option>
              <option value={3}>3 Sets</option>
              <option value={4}>4 Sets</option>
              <option value={5}>5 Sets</option>
              <option value={6}>6 Sets</option>
              <option value={7}>7 Sets</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Kafada (in)</label>
            <input
              type="number"
              step="0.5"
              required
              value={kafada}
              onChange={(e) => setKafada(e.target.value)}
              placeholder="15"
              className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Hannu (in)</label>
            <input
              type="number"
              step="0.5"
              required
              value={hannu}
              onChange={(e) => setHannu(e.target.value)}
              placeholder="21"
              className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Riga (in)</label>
            <input
              type="number"
              step="0.5"
              required
              value={riga}
              onChange={(e) => setRiga(e.target.value)}
              placeholder="32"
              className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Wando (in)</label>
            <input
              type="number"
              step="0.5"
              required
              value={wando}
              onChange={(e) => setWando(e.target.value)}
              placeholder="38"
              className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Body Fit</label>
            <button
              type="button"
              onClick={() => setIsBig(!isBig)}
              className={`w-full px-2 py-2 rounded-xl border text-xs font-medium transition flex items-center justify-center gap-1 ${isBig ? 'bg-amber-500/20 text-neutral-200 border-amber-500 shadow-sm ring-1 ring-amber-400' : 'bg-[#121212] text-neutral-400 border-amber-500/40 hover:border-amber-400'}`}
            >
              {isBig ? '[BIG]' : 'Regular'}
            </button>
          </div>

          <div className="col-span-2 sm:col-span-8 flex justify-end">
            <button
              type="submit"
              disabled={intakeLoading}
              className="px-5 py-2 rounded-xl bg-[#ededed] hover:bg-white text-[#121212] font-medium tracking-tight text-xs transition disabled:opacity-50"
            >
              {intakeLoading ? 'Adding...' : '+ Save Student (Enter)'}
            </button>
          </div>
        </form>
      </div>

      {/* BATCH DELEGATION TOOLBAR */}
      {selectedIds.length > 0 && (
        <div className="p-3.5 rounded-xl bg-indigo-950/80 border border-indigo-500/40 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-indigo-200">
            {selectedIds.length} Student(s) Selected
          </span>

          <div className="flex items-center gap-2">
            <select
              value={targetShopId}
              onChange={(e) => setTargetShopId(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-[#181818] border border-indigo-400/50 text-xs text-[#ededed] focus:outline-none"
            >
              <option value="">-- Central Queue (Unassigned) --</option>
              {availableShops.map((shop: any) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name} ({shop.location || 'Branch'})
                </option>
              ))}
            </select>

            <button
              onClick={handleBatchAssign}
              disabled={loadingAction}
              className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-[#ededed] font-medium text-xs transition"
            >
              Assign Selected →
            </button>
          </div>
        </div>
      )}

      {/* 4 OPERATIONAL TABS & SEARCH */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setActiveTab('ALL')}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition whitespace-nowrap ${
                activeTab === 'ALL' ? 'bg-amber-500 text-neutral-950' : 'bg-[#181818] text-neutral-400 hover:text-[#ededed]'
              }`}
            >
              All Students ({students.length})
            </button>
            <button
              onClick={() => setActiveTab('PENDING')}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition whitespace-nowrap ${
                activeTab === 'PENDING' ? 'bg-amber-500 text-neutral-950' : 'bg-[#181818] text-neutral-400 hover:text-[#ededed]'
              }`}
            >
              Pending ({pendingList.length})
            </button>
            <button
              onClick={() => setActiveTab('DONE')}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition whitespace-nowrap ${
                activeTab === 'DONE' ? 'bg-emerald-500 text-neutral-950' : 'bg-[#181818] text-neutral-400 hover:text-[#ededed]'
              }`}
            >
              Done ({doneList.length})
            </button>
            <button
              onClick={() => setActiveTab('RETURNED')}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition whitespace-nowrap ${
                activeTab === 'RETURNED' ? 'bg-rose-500 text-[#ededed]' : 'bg-[#181818] text-neutral-400 hover:text-[#ededed]'
              }`}
            >
              Returned / Fix ({returnedList.length})
              </button>
            </div>

            {/* Batch Cutting Sorters (Visible in Pending stage) */}
            {activeTab === 'PENDING' && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 mr-1 flex items-center gap-1">
                  Batch Cut:
                </span>
                <button
                  type="button"
                  onClick={() => setCuttingSort((prev) => (prev === 'RIGA_DESC' ? 'NONE' : 'RIGA_DESC'))}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border transition flex items-center gap-1.5 ${
                    cuttingSort === 'RIGA_DESC'
                      ? 'bg-amber-500 text-neutral-950 border-amber-400 shadow-md shadow-amber-500/20 font-medium tracking-tight'
                      : 'bg-[#181818] border-neutral-700/80 text-neutral-300 hover:text-[#ededed] hover:border-slate-500'
                  }`}
                >
                  Shirt Length (Riga ↓)
                </button>
                <button
                  type="button"
                  onClick={() => setCuttingSort((prev) => (prev === 'WANDO_DESC' ? 'NONE' : 'WANDO_DESC'))}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border transition flex items-center gap-1.5 ${
                    cuttingSort === 'WANDO_DESC'
                      ? 'bg-amber-500 text-neutral-950 border-amber-400 shadow-md shadow-amber-500/20 font-medium tracking-tight'
                      : 'bg-[#181818] border-neutral-700/80 text-neutral-300 hover:text-[#ededed] hover:border-slate-500'
                  }`}
                >
                  Trouser Length (Wando ↓)
                </button>
                {cuttingSort !== 'NONE' && (
                  <button
                    type="button"
                    onClick={() => setCuttingSort('NONE')}
                    className="text-[11px] text-neutral-400 hover:text-rose-400 underline ml-1"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}

            <div className="w-full sm:w-64">
            <input
              type="text"
              placeholder="Search student by name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#181818] border border-neutral-800/80 text-xs text-[#ededed] placeholder-slate-500 focus:outline-none focus:border-neutral-500"
            />
          </div>
        </div>

        {/* ROSTER TABLE */}
        <div className="overflow-x-auto rounded-2xl border border-neutral-800/80 bg-[#181818]/60 shadow-lg">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-[#121212]/80 text-[10px] uppercase font-medium text-neutral-400 border-b border-neutral-800/80">
              <tr>
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === filteredStudents.length && filteredStudents.length > 0}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filteredStudents.map((s) => s.id) : [])
                    }
                  />
                </th>
                <th className="p-3">Student Name</th>
                <th className="p-3">Sets</th>
                <th className="p-3">Kafada</th>
                <th className="p-3">Hannu</th>
                <th className="p-3">Riga</th>
                <th className="p-3">Wando</th>
                <th className="p-3">Assigned Branch</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {filteredStudents.map((st) => {
                const assignedShop = availableShops.find((s: any) => s.id === st.assigned_child_shop_id);

                return (
                  <tr key={st.id} className="hover:bg-[#222222]/30 transition">
                    <td className="p-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(st.id)}
                        onChange={() => toggleSelectStudent(st.id)}
                      />
                    </td>
                    <td className="p-3 font-sans font-medium text-[#ededed]">
                      {st.student_name}
                      {st.return_reason && (
                        <span className="block font-sans text-[11px] text-rose-300 mt-0.5">
                          ⚠️ Fix: {st.return_reason}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-neutral-400 font-medium">{st.sets_count} Set(s)</td>
                    <td className="p-3">{st.kafada}&quot;</td>
                    <td className="p-3">{st.hannu}&quot;</td>
                    <td className="p-3">{st.riga}&quot;</td>
                    <td className="p-3">{st.wando}&quot;</td>
                    <td className="p-3 font-sans">
                        <select
                          disabled={updatingStudentId === st.id}
                          value={st.assigned_child_shop_id || ""}
                          onChange={(e) => handleSingleAssign(st.id, e.target.value)}
                          className="px-2.5 py-1 rounded-lg bg-[#181818] border border-neutral-700/80 hover:border-amber-500/50 text-xs text-slate-200 focus:outline-none focus:border-neutral-500 cursor-pointer disabled:opacity-50"
                        >
                          <option value="">Central Atelier (Unassigned)</option>
                          {availableShops.map((shop: any) => (
                            <option key={shop.id} value={shop.id}>
                              {shop.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    <td className="p-3 font-sans">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                          st.status === 'DONE'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : st.status === 'RETURNED'
                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                            : 'bg-amber-500/20 text-neutral-400 border border-neutral-700'
                        }`}
                      >
                        {st.status}
                      </span>
                    </td>
                    <td className="p-3 text-right font-sans">
                      <div className="flex items-center justify-end gap-1.5">

                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            className="px-2.5 py-1 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] text-neutral-300 hover:text-[#ededed] border border-neutral-700/80 font-medium text-[11px] transition flex items-center gap-1"
                            title="Edit measurements"
                          >
                            ✏️ Edit
                          </button>
                        {st.status === 'PENDING' && (
                          <button
                            disabled={loadingAction}
                            onClick={() => handleMarkDone(st.id)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[#ededed] font-medium text-[11px] transition"
                          >
                            ✓ Mark Done
                          </button>
                        )}

                        {st.status === 'DONE' && (
                          <button
                            disabled={loadingAction}
                            onClick={() => handleFlagReturn(st.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-[#ededed] border border-rose-500/40 font-medium text-[11px] transition"
                          >
                            ⚠️ Return for Fix
                          </button>
                        )}

                        {st.status === 'RETURNED' && (
                          <button
                            disabled={loadingAction}
                            onClick={() => handleResolveReturn(st.id)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[#ededed] font-medium text-[11px] transition"
                          >
                            ✓ Alteration Resolved
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredStudents.length === 0 && (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500 text-xs font-sans">
                    No students found in this view.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

    
      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-[#181818] border border-neutral-800/80 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#ededed]">Edit Student Measurements</h3>
                <p className="text-xs text-neutral-400 mt-0.5">Correct details or body dimensions for this student.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="text-neutral-400 hover:text-[#ededed] text-lg p-1 transition"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[10px] font-medium text-neutral-400 uppercase mb-1">Student Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-neutral-700/80 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-neutral-400 uppercase mb-1">Sets Count</label>
                  <select
                    value={editSets}
                    onChange={(e) => setEditSets(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none"
                  >
                    <option value={1}>1 Set</option>
                    <option value={2}>2 Sets</option>
                    <option value={3}>3 Sets</option>
                    <option value={4}>4 Sets</option>
                    <option value={5}>5 Sets</option>
                    <option value={6}>6 Sets</option>
                    <option value={7}>7 Sets</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5 pt-1">
                <div>
                  <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Kafada</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={editKafada}
                    onChange={(e) => setEditKafada(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Hannu</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={editHannu}
                    onChange={(e) => setEditHannu(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Riga</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={editRiga}
                    onChange={(e) => setEditRiga(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-neutral-200 uppercase mb-1">Wando</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={editWando}
                    onChange={(e) => setEditWando(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-amber-500/40 text-xs text-[#ededed] focus:outline-none focus:border-neutral-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800/80">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] text-neutral-300 text-xs font-medium transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="px-4 py-2 rounded-xl bg-[#ededed] hover:bg-white text-[#121212] text-xs font-extrabold transition shadow-sm disabled:opacity-50"
                >
                  {editLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
