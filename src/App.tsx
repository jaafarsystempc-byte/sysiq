import { useState, useMemo } from 'react';
import { Calculator, RotateCcw, TrendingUp, TrendingDown, AlertTriangle, DollarSign, Target, BarChart3, Percent } from 'lucide-react';

type SymbolType = 'FOREX' | 'GOLD' | 'CRYPTO';
type DirectionType = 'BUY' | 'SELL';

interface FormData {
  accountBalance: string;
  riskPercent: string;
  symbol: SymbolType;
  direction: DirectionType;
  entryPrice: string;
  slPrice: string;
  tpPrice: string;
}

interface CalculationResult {
  riskAmount: number;
  slDistance: number;
  rrRatio: number;
  lotSize: number;
  maxProfit: number;
}

const CONTRACT_SIZES: Record<SymbolType, number> = {
  FOREX: 100000,
  GOLD: 100,
  CRYPTO: 1,
};

const PIP_SIZE_FOREX = 0.0001;
const PIP_VALUE_FOREX = 10;
const POINT_SIZE_GOLD = 0.1;
const POINT_VALUE_GOLD = 10;

function roundLot(lot: number): number {
  if (lot >= 0.01) {
    return Math.round(lot * 100) / 100;
  }
  return Math.round(lot * 1000) / 1000;
}

function calculateLotSize(symbol: SymbolType, slRaw: number, riskAmount: number): number {
  switch (symbol) {
    case 'FOREX': {
      const slPips = slRaw / PIP_SIZE_FOREX;
      return riskAmount / (slPips * PIP_VALUE_FOREX);
    }
    case 'GOLD': {
      const slPoints = slRaw / POINT_SIZE_GOLD;
      return riskAmount / (slPoints * POINT_VALUE_GOLD);
    }
    case 'CRYPTO':
      return riskAmount / (slRaw * CONTRACT_SIZES.CRYPTO);
  }
}

function formatLotSize(lot: number): string {
  if (lot >= 0.01) {
    return lot.toFixed(2);
  }
  return lot.toFixed(3);
}

function getInputDecimalPlaces(value: string): number {
  const dotIndex = value.indexOf('.');
  if (dotIndex === -1) return 0;
  return value.length - dotIndex - 1;
}

function formatSlDistance(distance: number, entryPrice: string, slPrice: string): string {
  if (distance >= 1) {
    return distance.toFixed(2);
  }
  const precision = Math.max(
    getInputDecimalPlaces(entryPrice),
    getInputDecimalPlaces(slPrice),
    2
  );
  let formatted = distance.toFixed(precision);
  if (formatted.includes('.')) {
    formatted = formatted.replace(/(\.\d*?)0+$/, '$1');
  }
  return formatted;
}

export default function App() {
  const [formData, setFormData] = useState<FormData>({
    accountBalance: '',
    riskPercent: '',
    symbol: 'FOREX',
    direction: 'BUY',
    entryPrice: '',
    slPrice: '',
    tpPrice: '',
  });

  const validation = useMemo(() => {
    const errors: string[] = [];
    const accountBalance = parseFloat(formData.accountBalance);
    const riskPercent = parseFloat(formData.riskPercent);
    const entryPrice = parseFloat(formData.entryPrice);
    const slPrice = parseFloat(formData.slPrice);
    const tpPrice = parseFloat(formData.tpPrice);

    // Edge case protection: NaN and invalid values
    if (isNaN(accountBalance) || accountBalance <= 0) {
      errors.push('Invalid account balance');
    }
    if (isNaN(riskPercent) || riskPercent <= 0 || riskPercent > 100) {
      errors.push('Risk percent must be between 0-100');
    }
    if (isNaN(entryPrice) || entryPrice <= 0) {
      errors.push('Invalid entry price');
    }
    if (isNaN(slPrice) || slPrice <= 0) {
      errors.push('Invalid stop loss price');
    }
    if (isNaN(tpPrice) || tpPrice <= 0) {
      errors.push('Invalid take profit price');
    }

    if (errors.length === 0) {
      // Prevent TP equal to Entry
      if (tpPrice === entryPrice) {
        errors.push('TP cannot be equal to entry price');
      }

      // Direction-aware SL validation
      const slDistance = formData.direction === 'BUY'
        ? entryPrice - slPrice
        : slPrice - entryPrice;

      if (slDistance <= 0) {
        if (formData.direction === 'BUY') {
          errors.push('For BUY, SL must be below entry price');
        } else {
          errors.push('For SELL, SL must be above entry price');
        }
      }
    }

    return errors;
  }, [formData]);

  const results = useMemo<CalculationResult | null>(() => {
    if (validation.length > 0) return null;

    const accountBalance = parseFloat(formData.accountBalance);
    const riskPercent = parseFloat(formData.riskPercent);
    const entryPrice = parseFloat(formData.entryPrice);
    const slPrice = parseFloat(formData.slPrice);
    const tpPrice = parseFloat(formData.tpPrice);

    // Precision helper: round to 2 decimals
    const round2 = (n: number): number => Math.round(n * 100) / 100;

    // 1. Calculate Risk Amount
    const riskAmount = round2(accountBalance * (riskPercent / 100));

    // 2. Direction-aware SL Distance
    const slDistance = formData.direction === 'BUY'
      ? entryPrice - slPrice
      : slPrice - entryPrice;

    // 3. Divide-by-zero protection
    if (slDistance <= 0) return null;

    // 4. Calculate Risk:Reward Ratio
    const tpDistance = Math.abs(tpPrice - entryPrice);
    const rrRatio = round2(tpDistance / slDistance);

    // 5. Avoid Infinity and NaN
    if (!isFinite(rrRatio) || isNaN(rrRatio)) return null;

    // 6. Market-scaled lot calculation (FOREX pips, GOLD points, CRYPTO raw)
    const lotRaw = calculateLotSize(formData.symbol, slDistance, riskAmount);
    const lotSize = roundLot(lotRaw);
    if (!isFinite(lotSize) || isNaN(lotSize) || lotSize <= 0) return null;

    // 7. Max Profit = Risk Amount × RR Ratio
    const maxProfit = round2(riskAmount * rrRatio);

    return {
      riskAmount,
      slDistance,
      rrRatio,
      lotSize,
      maxProfit,
    };
  }, [formData, validation]);

  const handleInputChange = (field: keyof FormData, value: string) => {
    if (field === 'accountBalance' || field === 'riskPercent' || field === 'entryPrice' || field === 'slPrice' || field === 'tpPrice') {
      if (value === '' || /^\d*\.?\d*$/.test(value)) {
        setFormData(prev => ({ ...prev, [field]: value }));
      }
    } else {
      setFormData(prev => ({ ...prev, [field]: value }));
    }
  };

  const handleReset = () => {
    setFormData({
      accountBalance: '',
      riskPercent: '',
      symbol: 'FOREX',
      direction: 'BUY',
      entryPrice: '',
      slPrice: '',
      tpPrice: '',
    });
  };

  const isInputInvalid = (field: keyof FormData): boolean => {
    const value = formData[field];
    if (value === '') return false;

    if (field === 'accountBalance') {
      const num = parseFloat(value);
      return isNaN(num) || num < 0;
    }
    if (field === 'riskPercent') {
      const num = parseFloat(value);
      return isNaN(num) || num < 0 || num > 100;
    }
    if (field === 'entryPrice' || field === 'slPrice' || field === 'tpPrice') {
      const num = parseFloat(value);
      return isNaN(num) || num <= 0;
    }
    return false;
  };

  const formatNumber = (num: number): string => {
    return num.toFixed(2);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur-sm border-b border-slate-800">
        <div className="max-w-lg mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/20 rounded-xl">
                <Calculator className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">Risk Calculator</h1>
                <p className="text-xs text-slate-400">Professional Trading Tool</p>
              </div>
            </div>
            <button
              onClick={handleReset}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors text-sm font-medium text-slate-300"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
        {/* Account Settings Card */}
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700/50 p-5">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Account Settings</h2>

          <div className="space-y-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                Account Balance
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-medium">$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="10000"
                  value={formData.accountBalance}
                  onChange={(e) => handleInputChange('accountBalance', e.target.value)}
                  className={`w-full pl-8 pr-4 py-3.5 bg-slate-900/50 border rounded-xl text-lg font-semibold text-white placeholder-slate-600 focus:outline-none focus:ring-2 transition-all ${
                    isInputInvalid('accountBalance')
                      ? 'border-red-500/50 focus:ring-red-500/50'
                      : 'border-slate-700 focus:ring-emerald-500/50 focus:border-emerald-500/50'
                  }`}
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                <Percent className="w-4 h-4 text-amber-400" />
                Risk Percent
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="1"
                  value={formData.riskPercent}
                  onChange={(e) => handleInputChange('riskPercent', e.target.value)}
                  className={`w-full pl-4 pr-8 py-3.5 bg-slate-900/50 border rounded-xl text-lg font-semibold text-white placeholder-slate-600 focus:outline-none focus:ring-2 transition-all ${
                    isInputInvalid('riskPercent')
                      ? 'border-red-500/50 focus:ring-red-500/50'
                      : 'border-slate-700 focus:ring-emerald-500/50 focus:border-emerald-500/50'
                  }`}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-medium">%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Trade Setup Card */}
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700/50 p-5">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Trade Setup</h2>

          <div className="space-y-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                Symbol
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['FOREX', 'GOLD', 'CRYPTO'] as SymbolType[]).map((symbol) => (
                  <button
                    key={symbol}
                    onClick={() => handleInputChange('symbol', symbol)}
                    className={`py-3 px-4 rounded-xl font-semibold text-sm transition-all ${
                      formData.symbol === symbol
                        ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                        : 'bg-slate-900/50 text-slate-400 hover:bg-slate-900 hover:text-slate-300'
                    }`}
                  >
                    {symbol}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                Direction
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleInputChange('direction', 'BUY')}
                  className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-sm transition-all ${
                    formData.direction === 'BUY'
                      ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                      : 'bg-slate-900/50 text-slate-400 hover:bg-slate-900 hover:text-slate-300'
                  }`}
                >
                  <TrendingUp className="w-4 h-4" />
                  BUY
                </button>
                <button
                  onClick={() => handleInputChange('direction', 'SELL')}
                  className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-sm transition-all ${
                    formData.direction === 'SELL'
                      ? 'bg-red-500 text-white shadow-lg shadow-red-500/30'
                      : 'bg-slate-900/50 text-slate-400 hover:bg-slate-900 hover:text-slate-300'
                  }`}
                >
                  <TrendingDown className="w-4 h-4" />
                  SELL
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Entry</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="1.1000"
                  value={formData.entryPrice}
                  onChange={(e) => handleInputChange('entryPrice', e.target.value)}
                  className={`w-full px-3 py-3 bg-slate-900/50 border rounded-xl text-base font-semibold text-white placeholder-slate-600 focus:outline-none focus:ring-2 transition-all ${
                    isInputInvalid('entryPrice')
                      ? 'border-red-500/50 focus:ring-red-500/50'
                      : 'border-slate-700 focus:ring-emerald-500/50 focus:border-emerald-500/50'
                  }`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-red-400 mb-2">SL</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="1.0950"
                  value={formData.slPrice}
                  onChange={(e) => handleInputChange('slPrice', e.target.value)}
                  className={`w-full px-3 py-3 bg-slate-900/50 border rounded-xl text-base font-semibold text-white placeholder-slate-600 focus:outline-none focus:ring-2 transition-all ${
                    isInputInvalid('slPrice')
                      ? 'border-red-500/50 focus:ring-red-500/50'
                      : 'border-slate-700 focus:ring-red-500/50 focus:border-red-500/50'
                  }`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-emerald-400 mb-2">TP</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="1.1100"
                  value={formData.tpPrice}
                  onChange={(e) => handleInputChange('tpPrice', e.target.value)}
                  className={`w-full px-3 py-3 bg-slate-900/50 border rounded-xl text-base font-semibold text-white placeholder-slate-600 focus:outline-none focus:ring-2 transition-all ${
                    isInputInvalid('tpPrice')
                      ? 'border-red-500/50 focus:ring-red-500/50'
                      : 'border-slate-700 focus:ring-emerald-500/50 focus:border-emerald-500/50'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Error Messages */}
        {validation.length > 0 && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                {validation.map((error, index) => (
                  <p key={index} className="text-sm text-red-300">{error}</p>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Results Card */}
        {results && (
          <div className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-sm rounded-2xl border border-emerald-500/30 p-5 shadow-lg shadow-emerald-500/5">
            <div className="flex items-center gap-2 mb-5">
              <Target className="w-5 h-5 text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Calculated Results</h2>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-900/50 rounded-xl p-4">
                <p className="text-xs text-slate-400 mb-1">Risk Amount</p>
                <p className="text-xl font-bold text-white">
                  ${formatNumber(results.riskAmount)}
                </p>
              </div>

              <div className="bg-slate-900/50 rounded-xl p-4">
                <p className="text-xs text-slate-400 mb-1">SL Distance</p>
                <p className="text-xl font-bold text-red-400">
                  {formatSlDistance(results.slDistance, formData.entryPrice, formData.slPrice)}
                </p>
              </div>

              <div className="bg-slate-900/50 rounded-xl p-4">
                <p className="text-xs text-slate-400 mb-1">Risk:Reward</p>
                <p className="text-xl font-bold text-amber-400">
                  1:{formatNumber(results.rrRatio)}
                </p>
              </div>

              <div className="bg-slate-900/50 rounded-xl p-4">
                <p className="text-xs text-slate-400 mb-1">Lot Size</p>
                <p className="text-xl font-bold text-emerald-400">
                  {formatLotSize(results.lotSize)}
                </p>
              </div>

              <div className="col-span-2 bg-gradient-to-r from-emerald-500/20 to-emerald-600/20 rounded-xl p-4 border border-emerald-500/30">
                <p className="text-xs text-emerald-300 mb-1">Max Profit Potential</p>
                <p className="text-2xl font-bold text-emerald-400">
                  ${formatNumber(results.maxProfit)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Asset Contract Sizes Info */}
        <div className="bg-slate-800/30 rounded-xl p-4 text-xs text-slate-500 space-y-1">
          <p className="font-medium text-slate-400 mb-2">Contract Sizes:</p>
          <div className="flex justify-between">
            <span>FOREX</span>
            <span className="text-slate-400">100,000 units</span>
          </div>
          <div className="flex justify-between">
            <span>GOLD</span>
            <span className="text-slate-400">100 oz</span>
          </div>
          <div className="flex justify-between">
            <span>CRYPTO</span>
            <span className="text-slate-400">1 unit</span>
          </div>
        </div>
      </div>
    </div>
  );
}
