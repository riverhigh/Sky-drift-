import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Backpack,
  Coffee,
  Droplets,
  Package,
  Refrigerator,
  Snowflake,
  Trash2,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import {
  BAG_COLS,
  BAG_ROWS,
  FRIDGE_COLS,
  FRIDGE_ROWS,
  getItemDef,
  isStorableInFridge,
  type InventorySlot,
  type ItemDef,
} from '../game/inventory';

type GridKind = 'bag' | 'fridge';

interface SelectedRef {
  grid: GridKind;
  index: number;
}

interface BagFridgeModalProps {
  mode: 'bag' | 'fridge';
  bagSlots: (InventorySlot | null)[];
  fridgeSlots: (InventorySlot | null)[];
  hunger: number;
  thirst: number;
  credits: number;
  onClose: () => void;
  onConsume: (grid: GridKind, index: number) => void;
  onTransfer: (from: GridKind, index: number, qty: number) => void;
  onMoveOrSwap: (grid: GridKind, fromIndex: number, toIndex: number) => void;
  onDrop: (grid: GridKind, index: number) => void;
}

function ItemGlyph({ def, className = 'w-5 h-5' }: { def: ItemDef; className?: string }) {
  if (def.category === 'drink') {
    return <Coffee className={className} style={{ color: def.accent }} />;
  }
  if (def.category === 'food') {
    return <Utensils className={className} style={{ color: def.accent }} />;
  }
  return <Package className={className} style={{ color: def.accent }} />;
}

export function BagFridgeModal({
  mode,
  bagSlots,
  fridgeSlots,
  hunger,
  thirst,
  credits,
  onClose,
  onConsume,
  onTransfer,
  onMoveOrSwap,
  onDrop,
}: BagFridgeModalProps) {
  const [selected, setSelected] = useState<SelectedRef | null>(null);
  const [movingFrom, setMovingFrom] = useState<SelectedRef | null>(null);

  const slotsOf = (g: GridKind) => (g === 'bag' ? bagSlots : fridgeSlots);
  const selectedSlot = selected ? slotsOf(selected.grid)[selected.index] ?? null : null;
  const selectedDef = selectedSlot ? getItemDef(selectedSlot.itemId) : null;

  const handleCellClick = (grid: GridKind, index: number) => {
    const slot = slotsOf(grid)[index];

    // If user is moving/swapping within the same grid
    if (movingFrom) {
      if (movingFrom.grid === grid && movingFrom.index !== index) {
        onMoveOrSwap(grid, movingFrom.index, index);
        setSelected({ grid, index });
        setMovingFrom(null);
        return;
      }
      if (movingFrom.grid !== grid && mode === 'fridge' && !slot) {
        // Quick place into the other container
        const fromSlot = slotsOf(movingFrom.grid)[movingFrom.index];
        if (fromSlot) {
          onTransfer(movingFrom.grid, movingFrom.index, fromSlot.qty);
          setSelected(null);
          setMovingFrom(null);
          return;
        }
      }
      setMovingFrom(null);
    }

    if (slot) {
      setSelected({ grid, index });
    } else {
      setSelected(null);
    }
  };

  const renderGrid = (grid: GridKind, cols: number, rows: number, title: string, accent: string) => {
    const slots = slotsOf(grid);
    const used = slots.filter(Boolean).length;
    return (
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5">
            {grid === 'fridge' ? (
              <Refrigerator className="w-4 h-4 text-sky-300" />
            ) : (
              <Backpack className="w-4 h-4 text-emerald-300" />
            )}
            <span className="font-display text-xs font-bold tracking-wider text-white uppercase">
              {title}
            </span>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            {rows}×{cols} · {used}/{slots.length}
          </span>
        </div>

        <div
          className="grid gap-1.5 p-2 rounded-xl bg-slate-900/85 border border-white/10"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {slots.map((slot, idx) => {
            const def = slot ? getItemDef(slot.itemId) : null;
            const isSel = selected?.grid === grid && selected.index === idx;
            const isMov = movingFrom?.grid === grid && movingFrom.index === idx;
            return (
              <button
                key={`${grid}-${idx}`}
                type="button"
                onClick={() => handleCellClick(grid, idx)}
                className={`relative aspect-square rounded-lg border flex flex-col items-center justify-center p-1 transition-all cursor-pointer select-none ${
                  isMov
                    ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/70'
                    : isSel
                      ? 'bg-slate-800 border-sky-400 ring-1 ring-sky-400/60'
                      : slot
                        ? 'bg-slate-950/90 border-white/15 hover:border-white/35'
                        : 'bg-slate-950/40 border-white/6 hover:border-white/20'
                }`}
                style={
                  slot && def && !isSel && !isMov
                    ? { borderColor: `${accent}40` }
                    : undefined
                }
                title={def ? `${def.name} ×${slot!.qty}` : `Empty Slot (${Math.floor(idx / cols) + 1},${(idx % cols) + 1})`}
              >
                {slot && def ? (
                  <>
                    <ItemGlyph def={def} className="w-5 h-5" />
                    <span className="mt-1 text-[9px] leading-tight font-medium text-slate-200 truncate w-full text-center">
                      {def.shortName}
                    </span>
                    <span className="absolute top-1 right-1 px-1 rounded bg-slate-950/90 text-[9px] font-mono font-bold text-white leading-tight border border-white/10">
                      {slot.qty}
                    </span>
                    {slot.chilled && (
                      <Snowflake className="absolute top-1 left-1 w-2.5 h-2.5 text-cyan-300" />
                    )}
                  </>
                ) : (
                  <span className="text-[8px] font-mono text-slate-700">
                    {Math.floor(idx / cols) + 1}·{(idx % cols) + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const canStoreSelected =
    mode === 'fridge' && selected?.grid === 'bag' && selectedDef ? isStorableInFridge(selectedDef.id) : false;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div
        className={`rounded-2xl bg-slate-950/96 border border-white/20 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col ${
          mode === 'fridge' ? 'w-[min(860px,97vw)]' : 'w-[min(520px,96vw)]'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            {mode === 'fridge' ? (
              <Refrigerator className="w-5 h-5 text-sky-300" />
            ) : (
              <Backpack className="w-5 h-5 text-emerald-300" />
            )}
            <div>
              <div className="font-display text-sm font-bold tracking-wider text-white">
                {mode === 'fridge' ? 'SMART FRIDGE & PLAYER BAG' : 'PLAYER BAG'}
              </div>
              <div className="text-[11px] text-slate-400">
                {mode === 'fridge'
                  ? 'Store food & drinks to chill them (+20% bonus), or eat & drink directly.'
                  : 'Row × column pack. Click any item to eat, drink, use, or move.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close inventory"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Vitals strip */}
        <div className="grid grid-cols-3 gap-2 px-4 py-2 bg-slate-900/60 border-b border-white/10 text-[11px] font-display">
          <div className="flex items-center gap-2">
            <Utensils className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-400">HUNGER</span>
                <span className={hunger < 25 ? 'text-rose-400 font-bold' : 'text-amber-200 font-bold'}>
                  {Math.round(hunger)}%
                </span>
              </div>
              <div className="h-1.5 rounded bg-slate-800 overflow-hidden mt-0.5">
                <div
                  className={`h-full transition-all ${hunger < 25 ? 'bg-rose-500' : 'bg-amber-400'}`}
                  style={{ width: `${Math.max(0, Math.min(100, hunger))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Droplets className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-400">THIRST</span>
                <span className={thirst < 25 ? 'text-rose-400 font-bold' : 'text-sky-200 font-bold'}>
                  {Math.round(thirst)}%
                </span>
              </div>
              <div className="h-1.5 rounded bg-slate-800 overflow-hidden mt-0.5">
                <div
                  className={`h-full transition-all ${thirst < 25 ? 'bg-rose-500' : 'bg-sky-400'}`}
                  style={{ width: `${Math.max(0, Math.min(100, thirst))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-1.5 text-amber-300 font-bold tabular-nums">
            <span className="text-[10px] text-slate-400 font-normal">CR</span>
            <span>{credits.toLocaleString()}</span>
          </div>
        </div>

        {/* Grids */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          <div className={`flex flex-col ${mode === 'fridge' ? 'md:flex-row' : ''} gap-4`}>
            {mode === 'fridge' &&
              renderGrid('fridge', FRIDGE_COLS, FRIDGE_ROWS, 'Smart Fridge (3°C)', '#38bdf8')}
            {renderGrid('bag', BAG_COLS, BAG_ROWS, 'Player Bag', '#34d399')}
          </div>

          {/* Selected item action bar */}
          <div className="rounded-xl bg-slate-900/90 border border-white/12 p-3">
            {selected && selectedSlot && selectedDef ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className="w-10 h-10 rounded-lg border flex items-center justify-center shrink-0"
                    style={{
                      borderColor: `${selectedDef.accent}66`,
                      backgroundColor: `${selectedDef.accent}1a`,
                    }}
                  >
                    <ItemGlyph def={selectedDef} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display text-xs font-bold text-white">
                        {selectedDef.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">×{selectedSlot.qty}</span>
                      {selectedSlot.chilled && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[9px] font-display font-bold flex items-center gap-0.5">
                          <Snowflake className="w-2.5 h-2.5" /> CHILLED
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{selectedDef.desc}</p>
                    <div className="flex flex-wrap gap-2 mt-1 text-[10px] font-mono">
                      {selectedDef.hungerRestore > 0 && (
                        <span className="text-amber-300">+{selectedDef.hungerRestore} Hunger</span>
                      )}
                      {selectedDef.thirstRestore > 0 && (
                        <span className="text-sky-300">+{selectedDef.thirstRestore} Thirst</span>
                      )}
                      {selectedDef.boostRestore > 0 && (
                        <span className="text-emerald-300">
                          <Zap className="w-2.5 h-2.5 inline mr-0.5" />
                          +{Math.round(selectedDef.boostRestore * 100)}% Boost
                        </span>
                      )}
                      {selectedDef.sprintBuffSec > 0 && (
                        <span className="text-violet-300">Sprint {selectedDef.sprintBuffSec}s</span>
                      )}
                      {selectedDef.ammoRestore && <span className="text-blue-300">Full Ammo</span>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onConsume(selected.grid, selected.index);
                      if (selectedSlot.qty <= 1) setSelected(null);
                    }}
                    className="px-3 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-xs font-bold cursor-pointer"
                  >
                    {selectedDef.category === 'food'
                      ? 'EAT'
                      : selectedDef.category === 'drink'
                        ? 'DRINK'
                        : 'USE'}
                  </button>

                  {mode === 'fridge' && selected.grid === 'bag' && (
                    <button
                      type="button"
                      disabled={!canStoreSelected}
                      onClick={() => {
                        onTransfer('bag', selected.index, 1);
                        if (selectedSlot.qty <= 1) setSelected(null);
                      }}
                      title={canStoreSelected ? 'Add 1 to fridge' : 'Only food & drinks go in fridge'}
                      className="flex items-center gap-1 px-2.5 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-100 font-display text-[11px] font-bold disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      <span>TO FRIDGE</span>
                    </button>
                  )}

                  {mode === 'fridge' && selected.grid === 'bag' && selectedSlot.qty > 1 && canStoreSelected && (
                    <button
                      type="button"
                      onClick={() => {
                        onTransfer('bag', selected.index, selectedSlot.qty);
                        setSelected(null);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-display text-[11px] font-bold cursor-pointer"
                    >
                      ALL
                    </button>
                  )}

                  {mode === 'fridge' && selected.grid === 'fridge' && (
                    <button
                      type="button"
                      onClick={() => {
                        onTransfer('fridge', selected.index, 1);
                        if (selectedSlot.qty <= 1) setSelected(null);
                      }}
                      className="flex items-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 font-display text-[11px] font-bold cursor-pointer"
                    >
                      <span>TO BAG</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}

                  {mode === 'fridge' && selected.grid === 'fridge' && selectedSlot.qty > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        onTransfer('fridge', selected.index, selectedSlot.qty);
                        setSelected(null);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-display text-[11px] font-bold cursor-pointer"
                    >
                      ALL
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMovingFrom(
                        movingFrom?.grid === selected.grid && movingFrom.index === selected.index
                          ? null
                          : selected
                      );
                    }}
                    className={`px-2.5 py-2 rounded-lg border font-display text-[11px] font-bold cursor-pointer ${
                      movingFrom
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-800 border-white/15 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {movingFrom ? 'PICK SLOT' : 'MOVE'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onDrop(selected.grid, selected.index);
                      setSelected(null);
                    }}
                    className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 cursor-pointer"
                    title="Drop 1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400 text-center py-1">
                {movingFrom
                  ? 'Click any slot in the grid to move or swap this item.'
                  : 'Select an item slot above to eat, drink, move, or transfer between bag & fridge.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
