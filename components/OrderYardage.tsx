"use client";

import React, { useEffect, useState } from "react";
import { getDesignStep, getMinYards, SizeType } from "@/constants/designMinYards";

export interface OrderYardageProps {
  design: string;
  sizeType?: SizeType;
  onSizeTypeChange?: (sizeType: SizeType) => void;
  value?: number;
  onChange: (yards: number) => void;
  disabled?: boolean;
  id?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function OrderYardage({
  design,
  sizeType = "adult",
  onSizeTypeChange,
  value,
  onChange,
  disabled = false,
  id = "yards-ordered",
  open = true,
  onOpenChange,
}: OrderYardageProps) {
  const minYards = getMinYards(design, sizeType);
  const step = getDesignStep(design);

  const [draft, setDraft] = useState<string>(
    String(value !== undefined && value >= minYards ? value : minYards)
  );
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    const nextValue = value !== undefined && value >= minYards ? value : minYards;
    setDraft(String(nextValue));
    setWarning(null);
    if (value !== nextValue) {
      onChange(nextValue);
    }
  }, [design, sizeType, minYards, value, onChange]);

  const commitValue = (raw: number) => {
    if (!Number.isFinite(raw) || raw < minYards) {
      setDraft(String(minYards));
      setWarning(
        `Minimum ${minYards} yd required for ${sizeType}. Reset to ${minYards} yd.`
      );
      onChange(minYards);
      return;
    }
    const rounded = Math.round(raw * 100) / 100;
    setDraft(String(rounded));
    setWarning(null);
    onChange(rounded);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setDraft(text);
    const parsed = parseFloat(text);
    if (!Number.isNaN(parsed) && parsed >= minYards) {
      setWarning(null);
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    commitValue(parseFloat(draft));
  };

  const adjustBy = (delta: number) => {
    const current = parseFloat(draft);
    const base = Number.isFinite(current) ? current : minYards;
    commitValue(base + delta);
  };

  const handleSelectSize = (nextSize: SizeType) => {
    if (disabled) return;
    onSizeTypeChange?.(nextSize);
    const nextMin = getMinYards(design, nextSize);
    setDraft(String(nextMin));
    setWarning(null);
    onChange(nextMin);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(15, 23, 42, 0.55)",
        backdropFilter: "blur(3px)",
        padding: "16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          borderRadius: "16px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
          padding: "20px",
        }}
        className="space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
              Fabric Yardage Setup
            </p>
            <h3 id={`${id}-title`} className="text-lg font-extrabold text-slate-900">
              Choose Size &amp; Required Yards
            </h3>
          </div>
          {onOpenChange && (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close yardage popup"
              className="rounded-lg border px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              ✕
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-bold uppercase tracking-wide text-slate-600">
            1. Select Recipient Type
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            {(["adult", "child"] as SizeType[]).map((option) => {
              const active = sizeType === option;
              const optMin = getMinYards(design, option);
              return (
                <button
                  key={option}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectSize(option)}
                  style={{
                    border: active ? "2px solid #0f172a" : "1px solid #cbd5e1",
                    background: active ? "#0f172a" : "#f8fafc",
                    color: active ? "#ffffff" : "#0f172a",
                  }}
                  className="rounded-xl px-3 py-2.5 text-left transition"
                >
                  <div className="text-sm font-bold capitalize">{option}</div>
                  <div
                    style={{ color: active ? "#cbd5e1" : "#64748b" }}
                    className="text-xs"
                  >
                    Min {optMin} yd
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={id} className="text-xs font-bold uppercase tracking-wide text-slate-600">
              2. Required Yardage (yd)
            </label>
            <span className="text-xs font-semibold text-slate-500">
              Min {minYards} yd ({sizeType})
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabled || parseFloat(draft) <= minYards}
              onClick={() => adjustBy(-step)}
              aria-label="Decrease yardage"
              className="h-11 w-11 rounded-xl border border-slate-300 bg-white text-lg font-bold text-slate-900 disabled:opacity-40"
            >
              −
            </button>

            <input
              id={id}
              name="yards_ordered"
              type="number"
              inputMode="decimal"
              min={minYards}
              step={step}
              value={draft}
              disabled={disabled}
              onChange={handleInputChange}
              onBlur={handleBlur}
              aria-describedby={warning ? `${id}-warning` : undefined}
              className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-center text-base font-bold text-slate-900 tabular-nums"
            />

            <button
              type="button"
              disabled={disabled}
              onClick={() => adjustBy(step)}
              aria-label="Increase yardage"
              className="h-11 w-11 rounded-xl border border-slate-300 bg-white text-lg font-bold text-slate-900 disabled:opacity-40"
            >
              +
            </button>
          </div>

          {warning && (
            <p id={`${id}-warning`} role="alert" className="text-xs font-medium text-red-600">
              {warning}
            </p>
          )}
        </div>

        {onOpenChange && (
          <button
            type="button"
            onClick={() => {
              commitValue(parseFloat(draft));
              onOpenChange(false);
            }}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
          >
            Confirm {draft || minYards} yd ({sizeType})
          </button>
        )}
      </div>
    </div>
  );
}