import { Building2, Coffee, HeartPulse, ShoppingBag, X } from 'lucide-react';
import type { CitySpotInfo, CitySpotItem } from '../game/citySpots';

interface CitySpotModalProps {
  spot: CitySpotInfo;
  credits: number;
  bankBalance: number;
  bankInterestAccrued: number;
  onClose: () => void;
  onBuyItem: (item: CitySpotItem) => void;
  onBuyToBag?: (item: CitySpotItem) => void;
  onBankDeposit: (amount: number) => void;
  onBankWithdraw: (amount: number) => void;
  onClaimInterest: () => void;
}

export function CitySpotModal({
  spot,
  credits,
  bankBalance,
  bankInterestAccrued,
  onClose,
  onBuyItem,
  onBuyToBag,
  onBankDeposit,
  onBankWithdraw,
  onClaimInterest,
}: CitySpotModalProps) {
  const Icon =
    spot.kind === 'bank'
      ? Building2
      : spot.kind === 'supermarket'
        ? ShoppingBag
        : spot.kind === 'cafe'
          ? Coffee
          : HeartPulse;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="w-[min(700px,95vw)] max-h-[86vh] flex flex-col rounded-2xl bg-slate-950/96 border border-white/20 shadow-2xl overflow-hidden">
        {/* Header */}
        <div
          className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 shrink-0"
          style={{ background: 'linear-gradient(135deg, rgba(15,23,42,0.95), rgba(30,41,59,0.75))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
              style={{
                borderColor: `${spot.accentCss}66`,
                backgroundColor: `${spot.accentCss}1f`,
                color: spot.accentCss,
              }}
            >
              <Icon className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold tracking-wider text-white truncate">
                {spot.name}
              </div>
              <div className="text-[11px] text-slate-300 truncate">{spot.subtitle}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Close storefront"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wallet strip */}
        <div className="flex items-center justify-between px-4 py-2 bg-slate-900/70 border-b border-white/10 text-xs font-display tabular-nums">
          <span className="text-slate-400">WALLET</span>
          <span className="font-bold text-amber-300">{credits.toLocaleString()} CR</span>
        </div>

        {/* Body */}
        {spot.kind === 'bank' ? (
          <div className="p-3 sm:p-3.5 space-y-2.5 overflow-y-auto">
            <div className="rounded-xl bg-slate-900/90 border border-amber-400/25 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-display tracking-wider text-slate-400 uppercase block">
                  Vault Balance · +5% / Day Yield
                </span>
                <div className="font-display text-xl font-bold text-amber-300 tabular-nums">
                  {bankBalance.toLocaleString()} CR
                </div>
              </div>
              {bankInterestAccrued > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-emerald-200">
                    +<strong className="tabular-nums">{bankInterestAccrued.toLocaleString()} CR</strong>
                  </span>
                  <button
                    type="button"
                    onClick={onClaimInterest}
                    className="px-2.5 py-1.5 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-[11px] font-bold cursor-pointer"
                  >
                    CLAIM
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1.5 rounded-xl bg-slate-900/60 border border-white/10 p-2.5">
                <div className="text-[10px] font-display font-bold tracking-wider text-slate-400 uppercase px-0.5">
                  Deposit to Vault
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[100, 500].map((amt) => (
                    <button
                      key={`dep-${amt}`}
                      type="button"
                      disabled={credits < amt}
                      onClick={() => onBankDeposit(amt)}
                      className="py-2 rounded-lg bg-slate-900 border border-amber-400/35 hover:border-amber-300 text-xs font-display font-bold text-amber-200 disabled:opacity-40 cursor-pointer"
                    >
                      +{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={credits <= 0}
                    onClick={() => onBankDeposit(credits)}
                    className="py-2 rounded-lg bg-amber-400/20 border border-amber-400/50 hover:bg-amber-400/30 text-xs font-display font-bold text-amber-200 disabled:opacity-40 cursor-pointer"
                  >
                    MAX
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl bg-slate-900/60 border border-white/10 p-2.5">
                <div className="text-[10px] font-display font-bold tracking-wider text-slate-400 uppercase px-0.5">
                  Withdraw to Wallet
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[100, 500].map((amt) => (
                    <button
                      key={`wd-${amt}`}
                      type="button"
                      disabled={bankBalance < amt}
                      onClick={() => onBankWithdraw(amt)}
                      className="py-2 rounded-lg bg-slate-900 border border-sky-400/35 hover:border-sky-300 text-xs font-display font-bold text-sky-200 disabled:opacity-40 cursor-pointer"
                    >
                      -{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={bankBalance <= 0}
                    onClick={() => onBankWithdraw(bankBalance)}
                    className="py-2 rounded-lg bg-sky-400/20 border border-sky-400/50 hover:bg-sky-400/30 text-xs font-display font-bold text-sky-200 disabled:opacity-40 cursor-pointer"
                  >
                    ALL
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto">
            {spot.items.map((item) => {
              const affordable = credits >= item.price;
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2 rounded-xl bg-slate-900/90 border border-white/10 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-xs font-bold text-white truncate">
                        {item.name}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-display font-bold uppercase shrink-0"
                        style={{
                          color: spot.accentCss,
                          backgroundColor: `${spot.accentCss}22`,
                        }}
                      >
                        {item.effectLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onBuyToBag && (
                      <button
                        type="button"
                        disabled={!affordable}
                        onClick={() => onBuyToBag(item)}
                        className="px-2.5 py-2 rounded-lg font-display text-[11px] font-bold border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        title={`Buy ${item.name} and store in bag`}
                      >
                        +BAG
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => onBuyItem(item)}
                      className="px-3 py-2 rounded-lg font-display text-xs font-bold shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      style={{
                        backgroundColor: affordable ? spot.accentCss : '#1e293b',
                        color: affordable ? '#020617' : '#64748b',
                      }}
                    >
                      {item.price} CR
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
