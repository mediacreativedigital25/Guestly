import React, { useState, useEffect } from 'react';
import {
  Users,
  Gift,
  AlertTriangle,
  CheckCircle2,
  Clock,
  UserCheck,
  History,
  X,
  Plus,
  Minus,
  Sparkles,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { Guest, PaxAuditLog } from '../types';

interface PaxSouvenirConfirmationModalProps {
  isOpen: boolean;
  guest: Guest | null;
  stationMode: 'checkin' | 'checkin_souvenir' | 'souvenir_only';
  activeSouvenirName?: string;
  operatorName: string;
  isEditMode?: boolean;
  isSubmitting?: boolean;
  onConfirm: (data: {
    actualPax: number;
    souvenirCount: number;
    note: string;
  }) => void | Promise<void>;
  onCancel: () => void;
}

export function PaxSouvenirConfirmationModal({
  isOpen,
  guest,
  stationMode,
  activeSouvenirName,
  operatorName,
  isEditMode = false,
  isSubmitting = false,
  onConfirm,
  onCancel,
}: PaxSouvenirConfirmationModalProps) {
  const initialQuota = Math.max(1, Number(guest?.initialPax ?? guest?.pax ?? 1));
  const currentActualPax = guest?.actualPax !== undefined ? Number(guest.actualPax) : initialQuota;
  
  const currentSouvenirDefault = (() => {
    if (guest?.actualSouvenirCount !== undefined && Number(guest.actualSouvenirCount) > 0) {
      return Number(guest.actualSouvenirCount);
    }
    if (guest?.souvenirTaken) return Math.max(1, Number(guest.souvenirQuantity || 1));
    if (guest?.actualSouvenirCount !== undefined) return Number(guest.actualSouvenirCount);
    if (stationMode === 'checkin_souvenir' || stationMode === 'souvenir_only') return 1;
    return 0;
  })();

  const [selectedPax, setSelectedPax] = useState<number>(currentActualPax);
  const [selectedSouvenir, setSelectedSouvenir] = useState<number>(currentSouvenirDefault);
  const [note, setNote] = useState<string>('');
  const [showAuditLogs, setShowAuditLogs] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && guest) {
      const q = Math.max(1, Number(guest.initialPax ?? guest.pax ?? 1));
      const act = guest.actualPax !== undefined ? Number(guest.actualPax) : q;
      const souv =
        guest.actualSouvenirCount !== undefined && Number(guest.actualSouvenirCount) > 0
          ? Number(guest.actualSouvenirCount)
          : guest.souvenirTaken
          ? Math.max(1, Number(guest.souvenirQuantity || 1))
          : guest.actualSouvenirCount !== undefined
          ? Number(guest.actualSouvenirCount)
          : stationMode === 'checkin_souvenir' || stationMode === 'souvenir_only'
          ? 1
          : 0;

      setSelectedPax(act);
      setSelectedSouvenir(souv);
      setNote(guest.checkInNotes || '');
      setShowAuditLogs(Boolean(isEditMode && guest.paxAuditLogs && guest.paxAuditLogs.length > 0));
    }
  }, [isOpen, guest?.id, isEditMode, stationMode]);

  if (!isOpen || !guest) return null;

  const paxDelta = selectedPax - initialQuota;
  const isVip = Boolean(guest.category && /vvip|vip/i.test(guest.category));
  const isVvip = Boolean(guest.category && /vvip/i.test(guest.category));
  const showSouvenirField = stationMode !== 'checkin' || isEditMode;

  const handlePaxPillClick = (val: number) => {
    setSelectedPax(val);
  };

  const handlePaxStep = (delta: number) => {
    setSelectedPax((prev) => Math.max(1, Math.min(50, prev + delta)));
  };

  const handleSouvenirStep = (delta: number) => {
    setSelectedSouvenir((prev) => Math.max(0, Math.min(20, prev + delta)));
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;
    onConfirm({
      actualPax: selectedPax,
      souvenirCount: selectedSouvenir,
      note: note.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-50 via-white to-slate-50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isEditMode
                  ? 'bg-amber-50 text-amber-600 border-amber-200'
                  : 'bg-emerald-50 text-emerald-600 border-emerald-200'
              }`}
            >
              {isEditMode ? <History className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {isEditMode ? 'Koreksi Kehadiran & Souvenir' : 'Konfirmasi Kedatangan Tamu'}
                </h3>
                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                  {guest.ticketCode}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Petugas: <strong className="text-slate-700">{operatorName}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Guest Identity Card */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-base font-bold text-slate-900 truncate flex items-center gap-1.5">
                  {isVip && <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />}
                  <span>{guest.name}</span>
                </h4>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  {guest.category && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        isVvip
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : isVip
                          ? 'bg-purple-100 text-purple-900 border-purple-300'
                          : 'bg-slate-200/70 text-slate-700 border-slate-300'
                      }`}
                    >
                      {guest.category}
                    </span>
                  )}
                  {guest.tableNumber && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                      🪑 Meja {guest.tableNumber}
                    </span>
                  )}
                  {guest.session && (
                    <span className="text-[10px] text-slate-500">
                      • Sesi: {guest.session}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] text-slate-400 block font-medium">Kuota Awal</span>
                <span className="text-xs font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 inline-block mt-0.5">
                  {initialQuota} Orang
                </span>
              </div>
            </div>
          </div>

          {/* Section 1: Number of Attendees (Actual Pax) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>Berapa Orang yang Hadir?</span>
              </label>
              <span className="text-[11px] text-slate-500 font-medium">
                Aktual: <strong className="text-indigo-600">{selectedPax} Orang</strong>
              </span>
            </div>

            {/* Quick-Tap Pill Buttons */}
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((num) => {
                const isSelected = selectedPax === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handlePaxPillClick(num)}
                    className={`py-2 text-xs font-bold rounded-xl transition-all border ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm ring-2 ring-indigo-200'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {num} Org
                  </button>
                );
              })}
            </div>

            {/* Stepper for custom precision */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500">Atur jumlah spesifik:</span>
              <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 overflow-hidden shrink-0">
                <button
                  type="button"
                  onClick={() => handlePaxStep(-1)}
                  disabled={selectedPax <= 1}
                  className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-200/80 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={selectedPax}
                  onChange={(e) => setSelectedPax(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="w-12 text-center text-xs font-bold text-slate-900 bg-transparent border-0 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handlePaxStep(1)}
                  className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-200/80 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Delta Warning Alert (Audit Highlight) */}
            {paxDelta > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/90 text-amber-900 text-xs flex items-start gap-2 animate-in fade-in duration-100">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Lonjakan Kehadiran (+{paxDelta} Orang Tambahan)
                  </p>
                  <p className="text-[11px] text-amber-800/90 mt-0.5">
                    Tamu hadir <strong>{selectedPax} orang</strong> dari kuota awal <strong>{initialQuota} orang</strong>. Data lonjakan ini akan dicatat dalam laporan audit WO.
                  </p>
                </div>
              </div>
            )}

            {paxDelta < 0 && (
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-start gap-2">
                <Clock className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <p className="text-[11px] text-sky-800">
                  Tamu hadir <strong>{selectedPax} orang</strong> (lebih sedikit dari kuota {initialQuota} orang).
                </p>
              </div>
            )}
          </div>

          {/* Section 2: Souvenir Distribution */}
          {showSouvenirField && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-purple-600" />
                  <span>Pembagian Souvenir</span>
                </label>
                {activeSouvenirName && (
                  <span className="text-[11px] text-purple-700 font-medium truncate max-w-[180px]">
                    {activeSouvenirName}
                  </span>
                )}
              </div>

              {/* Quick-select Souvenir options */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { count: 0, label: '0 Pcs' },
                  { count: 1, label: '1 Pcs' },
                  { count: 2, label: '2 Pcs' },
                  { count: 3, label: '3 Pcs' },
                ].map((opt) => {
                  const isSelected = selectedSouvenir === opt.count;
                  return (
                    <button
                      key={opt.count}
                      type="button"
                      onClick={() => setSelectedSouvenir(opt.count)}
                      className={`py-2 text-xs font-bold rounded-xl transition-all border ${
                        isSelected
                          ? 'bg-purple-600 text-white border-purple-700 shadow-sm ring-2 ring-purple-200'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Custom Souvenir Stepper */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-500">Jumlah souvenir diserahkan:</span>
                <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSouvenirStep(-1)}
                    disabled={selectedSouvenir <= 0}
                    className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-200/80 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-12 text-center text-xs font-bold text-slate-900">
                    {selectedSouvenir} Pcs
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSouvenirStep(1)}
                    className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-200/80 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Notes (Optional) */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <label className="text-[11px] font-semibold text-slate-600 block">
              Catatan Petugas (Opsional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Datang bersama keluarga, souvenir titip teman..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 placeholder:text-slate-400"
            />
          </div>

          {/* Audit History Timeline (Expandable in Edit Mode) */}
          {guest.paxAuditLogs && guest.paxAuditLogs.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAuditLogs(!showAuditLogs)}
                className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 w-full justify-between"
              >
                <span className="flex items-center gap-1">
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  Riwayat Audit Perubahan ({guest.paxAuditLogs.length})
                </span>
                <span className="text-[10px] text-indigo-600">
                  {showAuditLogs ? 'Tutup' : 'Lihat'}
                </span>
              </button>

              {showAuditLogs && (
                <div className="mt-2 space-y-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 max-h-36 overflow-y-auto">
                  {guest.paxAuditLogs.map((log: PaxAuditLog, idx: number) => {
                    const dt = new Date(log.timestamp);
                    const timeStr = !isNaN(dt.getTime())
                      ? dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                      : '-';
                    return (
                      <div key={idx} className="text-[11px] pb-1.5 border-b border-slate-200/60 last:border-0 last:pb-0">
                        <div className="flex items-center justify-between text-slate-700 font-medium">
                          <span className="font-semibold text-slate-900">{log.operator}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{timeStr}</span>
                        </div>
                        <div className="text-[10px] text-slate-600 mt-0.5 flex items-center gap-1">
                          <span>Pax: {log.initialPax}</span>
                          <ArrowRight className="w-2.5 h-2.5 text-slate-400" />
                          <strong className="text-indigo-700">{log.actualPax} Orang</strong>
                          {log.paxDelta !== 0 && (
                            <span className={log.paxDelta > 0 ? 'text-amber-600 font-bold' : 'text-slate-500'}>
                              ({log.paxDelta > 0 ? `+${log.paxDelta}` : log.paxDelta})
                            </span>
                          )}
                          {log.actualSouvenirCount !== undefined && (
                            <span className="text-purple-700 ml-1">
                              • Souvenir: {log.actualSouvenirCount} pcs
                            </span>
                          )}
                        </div>
                        {log.note && (
                          <p className="text-[10px] text-slate-500 italic mt-0.5">
                            "{log.note}"
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Bottom Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-xl transition-colors disabled:opacity-50"
          >
            Batal
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleSubmit()}
            className="flex-1 py-2.5 px-4 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
          >
            {isSubmitting ? (
              <span>Menyimpan...</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isEditMode
                    ? `Simpan Koreksi (${selectedPax} Orang)`
                    : `Konfirmasi Masuk (${selectedPax} Orang)`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
