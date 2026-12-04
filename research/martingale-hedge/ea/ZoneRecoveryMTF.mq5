//+------------------------------------------------------------------+
//|                                             ZoneRecoveryMTF.mq5  |
//|  Multi-timeframe signal + zone-recovery martingale ladder.       |
//|  Port of the JS study engine (martingale-hedge/lib.js):          |
//|  signal(), plan(), simCoin().  HEDGING accounts only.            |
//+------------------------------------------------------------------+
#property copyright "martingale-hedge study"
#property version   "1.00"
#property strict

#include <Trade\Trade.mqh>

#define MAX_LEGS 20

//--- enums -----------------------------------------------------------
enum ENUM_ZR_ENTRY
  {
   ENTRY_RSI_INTO_ZONE = 0,  // RSI crosses INTO the OS/OB zone (lib 'rsi')
   ENTRY_RSI_CROSS_BACK,     // RSI crosses back OUT of the zone (lib 'rsix')
   ENTRY_SWEEP,              // wick through last swing, close back inside, RSI<40/>60
   ENTRY_BREAKOUT,           // close breaks last swing, RSI>55/<45
   ENTRY_BB_RSI              // close outside BB and RSI in OS/OB zone
  };

enum ENUM_ZR_FILTER
  {
   FILTER_NONE = 0,
   FILTER_EMA_H1,            // trade with EMA200 on H1
   FILTER_EMA_H4,            // trade with EMA200 on H4
   FILTER_ICHI_H4,           // long above H4 cloud, short below
   FILTER_IN_CLOUD_H4,       // only when H4 close inside the cloud
   FILTER_SQUEEZE            // BB width < its 200-bar SMA
  };

enum ENUM_ZR_ZONE
  {
   ZONE_ATR = 0,             // Z = mult x ATR
   ZONE_RANGE                // Z = frac x (swing high - swing low), clamped 0.5..6 ATR
  };

enum ENUM_ZR_SIZING
  {
   SIZE_MULTIPLIER = 0,      // each leg = previous x multiplier
   SIZE_CALC                 // each leg solved so basket nets target at that side's TP
  };

enum ENUM_ZR_BASE
  {
   BASE_LOTS = 0,            // fixed lots for leg 1
   BASE_RISK                 // leg 1 sized so worst case = RiskPercent of equity
  };

//--- inputs ----------------------------------------------------------
input group "=== Signal ===";
input ENUM_TIMEFRAMES InpSignalTf   = PERIOD_M15;          // Signal timeframe
input ENUM_TIMEFRAMES InpTfH1       = PERIOD_H1;           // HTF filter 1 (EMA_H1)
input ENUM_TIMEFRAMES InpTfH4       = PERIOD_H4;           // HTF filter 2 (EMA_H4, Ichimoku)
input ENUM_ZR_ENTRY   InpEntry      = ENTRY_RSI_CROSS_BACK; // Entry type
input int             InpRsiPeriod  = 14;                  // RSI period
input double          InpRsiOs      = 30.0;                // RSI oversold level (OB = 100 - OS)
input int             InpBbPeriod   = 20;                  // BB period
input double          InpBbDev      = 2.0;                 // BB deviation
input int             InpSwingK     = 5;                   // Swing pivot: bars each side

input group "=== Filters ===";
input ENUM_ZR_FILTER  InpFilter     = FILTER_SQUEEZE;        // Higher-TF / regime filter
input bool            InpUseVolume  = true;                // Tick volume > mult x 20-bar mean
input double          InpVolMult    = 1.5;                 // Volume multiple

input group "=== Zone ===";
input ENUM_ZR_ZONE    InpZoneMode   = ZONE_ATR;            // Zone width mode
input int             InpAtrPeriod  = 14;                  // ATR period (signal TF)
input double          InpZoneAtrMult= 3.0;                 // ATR mode: Z = mult x ATR
input double          InpZoneRangeFrac = 0.3;              // RANGE mode: Z = frac x swing range
input double          InpTpRatio    = 1.0;                 // TP distance T = ratio x Z

input group "=== Ladder / sizing ===";
input int             InpMaxLegs    = 8;                   // Max legs N (1..20)
input ENUM_ZR_SIZING  InpSizing     = SIZE_CALC;           // Leg sizing
input double          InpMultiplier = 2.0;                 // Multiplier (MULTIPLIER mode)
input double          InpFeeRate    = 0.0005;              // Est. fee per side (fraction) for CALC/risk model
input double          InpSlipRate   = 0.0002;              // Est. slippage per side (fraction) for CALC/risk model
input ENUM_ZR_BASE    InpBase       = BASE_RISK;           // Base size mode
input double          InpBaseLots   = 0.01;                // Leg-1 lots (BASE_LOTS)
input double          InpRiskPercent= 1.0;                 // % equity lost at ladder worst case (BASE_RISK)
input bool            InpCheckMargin= true;                // Refuse basket if ladder margin > free margin

input group "=== Exit / protection ===";
input bool            InpCommBothSides = true;             // Count open commission twice (round turn) in basket P/L
input double          InpTimeStopHours = 0.0;              // Time stop in hours (0 = off)
input double          InpKillDdPercent = 10.0;              // Equity DD % from peak -> kill switch (0 = off)
input bool            InpClearKill  = false;               // true at start: clear kill flag + reset equity peak
input int             InpMaxSpreadPts = 0;                 // Max spread in points for new baskets (0 = off)
input bool            InpUseHours   = false;               // Trading-hours filter (server time)
input int             InpStartHour  = 0;                   // Start hour
input int             InpEndHour    = 24;                  // End hour (exclusive)

input group "=== General ===";
input long            InpMagic      = 20261204;            // Magic number
input int             InpDeviation  = 20;                  // Max deviation (points) market orders
input bool            InpWriteCsv   = true;                // Write basket CSV to MQL5/Files
input bool            InpAllowRealAccount = false;         // Research found NO edge (see ../RESULTS.md): refuses real accounts unless true

//--- globals ---------------------------------------------------------
CTrade   trade;
int      hRsi = INVALID_HANDLE, hAtr = INVALID_HANDLE, hBb = INVALID_HANDLE;
int      hEma1 = INVALID_HANDLE, hEma4 = INVALID_HANDLE;
datetime g_lastBar = 0;
int      g_Nin = 4;

// basket state
bool     g_active = false;
bool     g_closing = false;
bool     g_killed = false;
string   g_closeReason = "";
int      g_dir = 0, g_N = 0, g_legsSeen = 0;
double   g_U = 0, g_D = 0, g_Z = 0, g_T = 0, g_G = 0, g_lot1 = 0;
double   g_lots[MAX_LEGS];
datetime g_openTime = 0;
double   g_peak = 0;
int      g_failLog = 0;
string   g_pfx = "", g_cpfx = "";

//+------------------------------------------------------------------+
//| helpers                                                          |
//+------------------------------------------------------------------+
int LegDir(const int k)               // direction of leg k (0-based)
  {
   return g_dir * ((k % 2) ? -1 : 1);
  }

int LotDigits()
  {
   double s = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   int d = 0;
   while(d < 8 && MathAbs(s * MathPow(10, d) - MathRound(s * MathPow(10, d))) > 1e-9)
      d++;
   return d;
  }

// normalise a lot size to the symbol step; returns -1 if outside min/max
double NormLot(const double x, const bool down)
  {
   double step = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double mn   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double mx   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   if(step <= 0 || !MathIsValidNumber(x) || x <= 0)
      return -1;
   double n = down ? MathFloor(x / step + 1e-9) : MathRound(x / step);
   double v = NormalizeDouble(n * step, LotDigits());
   if(v < mn - 1e-9 || v > mx + 1e-9)
      return -1;
   return v;
  }

// account currency per 1.0 price move per 1 lot
double MoneyPerPrice(const bool profitSide)
  {
   double tv = SymbolInfoDouble(_Symbol, profitSide ? SYMBOL_TRADE_TICK_VALUE_PROFIT : SYMBOL_TRADE_TICK_VALUE_LOSS);
   if(tv <= 0)
      tv = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double ts = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(ts <= 0)
      return 0;
   return tv / ts;
  }

int CountPositions()
  {
   int n = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      if(PositionGetSymbol(i) != _Symbol)
         continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      n++;
     }
   return n;
  }

double BasketNet()   // floating P/L incl. commission and swap
  {
   double s = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      if(PositionGetSymbol(i) != _Symbol)
         continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      s += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP)
           + PositionGetDouble(POSITION_COMMISSION) * (InpCommBothSides ? 2.0 : 1.0);
     }
   return s;
  }

ulong FindPending()
  {
   for(int i = OrdersTotal() - 1; i >= 0; i--)
     {
      ulong t = OrderGetTicket(i);
      if(t == 0)
         continue;
      if(OrderGetString(ORDER_SYMBOL) != _Symbol)
         continue;
      if(OrderGetInteger(ORDER_MAGIC) != InpMagic)
         continue;
      ENUM_ORDER_TYPE ot = (ENUM_ORDER_TYPE)OrderGetInteger(ORDER_TYPE);
      if(ot == ORDER_TYPE_BUY_STOP || ot == ORDER_TYPE_SELL_STOP)
         return t;
     }
   return 0;
  }

void DeletePendings()
  {
   for(int i = OrdersTotal() - 1; i >= 0; i--)
     {
      ulong t = OrderGetTicket(i);
      if(t == 0)
         continue;
      if(OrderGetString(ORDER_SYMBOL) != _Symbol)
         continue;
      if(OrderGetInteger(ORDER_MAGIC) != InpMagic)
         continue;
      trade.OrderDelete(t);
     }
  }

//+------------------------------------------------------------------+
//| persistence (GlobalVariables)                                    |
//+------------------------------------------------------------------+
void SaveState()
  {
   GlobalVariableSet(g_pfx + "ACT", 1);
   GlobalVariableSet(g_pfx + "DIR", g_dir);
   GlobalVariableSet(g_pfx + "U", g_U);
   GlobalVariableSet(g_pfx + "D", g_D);
   GlobalVariableSet(g_pfx + "Z", g_Z);
   GlobalVariableSet(g_pfx + "T", g_T);
   GlobalVariableSet(g_pfx + "G", g_G);
   GlobalVariableSet(g_pfx + "N", g_N);
   GlobalVariableSet(g_pfx + "OPEN", (double)g_openTime);
   GlobalVariableSet(g_pfx + "LOT1", g_lot1);
   for(int k = 0; k < g_N; k++)
      GlobalVariableSet(g_pfx + "L" + IntegerToString(k), g_lots[k]);
  }

bool LoadState()
  {
   if(!GlobalVariableCheck(g_pfx + "ACT") || !GlobalVariableCheck(g_pfx + "N"))
      return false;
   g_dir  = (int)GlobalVariableGet(g_pfx + "DIR");
   g_U    = GlobalVariableGet(g_pfx + "U");
   g_D    = GlobalVariableGet(g_pfx + "D");
   g_Z    = GlobalVariableGet(g_pfx + "Z");
   g_T    = GlobalVariableGet(g_pfx + "T");
   g_G    = GlobalVariableGet(g_pfx + "G");
   g_N    = (int)GlobalVariableGet(g_pfx + "N");
   g_openTime = (datetime)(long)GlobalVariableGet(g_pfx + "OPEN");
   g_lot1 = GlobalVariableGet(g_pfx + "LOT1");
   if(g_N < 1 || g_N > MAX_LEGS || g_dir == 0)
      return false;
   for(int k = 0; k < g_N; k++)
     {
      string nm = g_pfx + "L" + IntegerToString(k);
      if(!GlobalVariableCheck(nm))
         return false;
      g_lots[k] = GlobalVariableGet(nm);
     }
   return true;
  }

void ResetState()
  {
   GlobalVariablesDeleteAll(g_pfx);
   g_active = false;
   g_closing = false;
   g_closeReason = "";
   g_dir = 0;
   g_N = 0;
   g_legsSeen = 0;
   g_failLog = 0;
   g_U = g_D = g_Z = g_T = g_G = g_lot1 = 0;
   g_openTime = 0;
  }

//+------------------------------------------------------------------+
//| plan(): port of lib.js plan()                                    |
//| m[k] = leg size as multiple of leg 1 (q[k]/q[0]); Rm = worst-case|
//| loss in price*lot units per 1 lot of leg 1.                      |
//+------------------------------------------------------------------+
bool BuildPlan(const int dir, const double U, const double D, const double T, const int N,
               double &m[], double &Rm)
  {
   double fee = InpFeeRate, slip = InpSlipRate, c = fee + slip;
   double q[MAX_LEGS], fills[MAX_LEGS];
   int    dd[MAX_LEGS];
   double P0 = (dir > 0) ? U : D;
   if(P0 <= 0 || N < 1 || N > MAX_LEGS)
      return false;
   ArrayResize(m, N);
   q[0] = 1.0 / P0;
   dd[0] = dir;
   fills[0] = P0 * (1.0 + slip * dir);
   double G = q[0] * T;                       // target per $1 first leg
   for(int k = 1; k < N; k++)
     {
      int d = dir * ((k % 2) ? -1 : 1);
      double lv = (d > 0) ? U : D;
      double f = lv * (1.0 + slip * d);
      double qk;
      if(InpSizing == SIZE_CALC)
        {
         double tp = (d > 0) ? (U + T) : (D - T);
         double A = 0;
         for(int i = 0; i < k; i++)
            A += q[i] * dd[i] * (tp - fills[i]) - fee * q[i] * fills[i] - c * tp * q[i];
         double B = d * (tp - f) - fee * f - c * tp;
         qk = (B > 0) ? MathMax((G - A) / B, q[k - 1]) : q[k - 1] * 2.0;
        }
      else
         qk = q[k - 1] * InpMultiplier;
      q[k] = qk;
      dd[k] = d;
      fills[k] = f;
     }
   // basket stop = where leg N+1 would open
   int dS = dir * ((N % 2) ? -1 : 1);
   double Ls = ((dS > 0) ? U : D) * (1.0 - slip * dS);
   double pnl = 0, Q = 0;
   for(int i = 0; i < N; i++)
     {
      pnl += q[i] * dd[i] * (Ls - fills[i]) - fee * q[i] * fills[i];
      Q += q[i];
     }
   pnl -= c * Ls * Q;
   double R = -pnl;
   for(int k = 0; k < N; k++)
      m[k] = q[k] * P0;
   Rm = R * P0;
   return (MathIsValidNumber(Rm) && Rm > 0);
  }

// lots per leg from lot1 and multiples; false if any leg is not tradeable
bool SizeLegs(const double lot1, const double &m[], const int N, double &lots[])
  {
   ArrayResize(lots, N);
   lots[0] = lot1;
   double total = lot1;
   for(int k = 1; k < N; k++)
     {
      double v = NormLot(lot1 * m[k], false);
      if(v < 0)
        {
         PrintFormat("ZR: leg %d size %.5f lots outside min/max/step -> basket refused", k + 1, lot1 * m[k]);
         return false;
        }
      lots[k] = v;
      total += v;
     }
   double lim = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_LIMIT);
   if(lim > 0 && total > lim + 1e-9)
     {
      PrintFormat("ZR: ladder total %.2f lots exceeds SYMBOL_VOLUME_LIMIT %.2f -> basket refused", total, lim);
      return false;
     }
   return true;
  }

//+------------------------------------------------------------------+
//| indicators / signal                                              |
//+------------------------------------------------------------------+
// last confirmed swing high/low (fractal, K bars each side, usable K bars after pivot)
void GetSwings(double &sh, double &sl)
  {
   sh = 0; sl = 0;
   int K = InpSwingK, need = 1500;
   double hi[], lo[];
   ArraySetAsSeries(hi, true);
   ArraySetAsSeries(lo, true);
   int g1 = CopyHigh(_Symbol, InpSignalTf, 1, need, hi);
   int g2 = CopyLow(_Symbol, InpSignalTf, 1, need, lo);
   int n = MathMin(g1, g2);
   if(n < 2 * K + 2)
      return;
   bool fh = false, fl = false;
   // index 0 = last closed bar (i). pivot candidate j = i-K -> index K. q>j = older.
   for(int j = K; j < n - K && (!fh || !fl); j++)
     {
      if(!fh)
        {
         bool ok = true;
         for(int q = j - K; q <= j + K && ok; q++)
           {
            if(q == j)
               continue;
            if(q > j) { if(hi[q] >= hi[j]) ok = false; }
            else      { if(hi[q] >  hi[j]) ok = false; }
           }
         if(ok) { sh = hi[j]; fh = true; }
        }
      if(!fl)
        {
         bool ok = true;
         for(int q = j - K; q <= j + K && ok; q++)
           {
            if(q == j)
               continue;
            if(q > j) { if(lo[q] <= lo[j]) ok = false; }
            else      { if(lo[q] <  lo[j]) ok = false; }
           }
         if(ok) { sl = lo[j]; fl = true; }
        }
     }
  }

double MidHL(const double &h[], const double &l[], const int start, const int len)
  {
   double mx = -DBL_MAX, mn = DBL_MAX;
   for(int i = start; i < start + len; i++)
     {
      if(h[i] > mx) mx = h[i];
      if(l[i] < mn) mn = l[i];
     }
   return (mx + mn) / 2.0;
  }

// H4 cloud at the last closed H4 bar, from closed bars only: Senkou A/B 9/26/52 displaced 26
bool CloudH4(double &top, double &bot, double &c4)
  {
   double hh[], ll[];
   ArraySetAsSeries(hh, true);
   ArraySetAsSeries(ll, true);
   if(CopyHigh(_Symbol, InpTfH4, 1, 80, hh) < 78 || CopyLow(_Symbol, InpTfH4, 1, 80, ll) < 78)
      return false;
   double ten = MidHL(hh, ll, 26, 9), kij = MidHL(hh, ll, 26, 26), sbv = MidHL(hh, ll, 26, 52);
   double sa = (ten + kij) / 2.0;
   top = MathMax(sa, sbv);
   bot = MathMin(sa, sbv);
   c4 = iClose(_Symbol, InpTfH4, 1);
   return (c4 > 0);
  }

// BB width (4*sd/mid) at shift 1 is below its 200-bar SMA
bool SqueezeOk()
  {
   double bm[], bu[], bl[];
   ArraySetAsSeries(bm, true);
   ArraySetAsSeries(bu, true);
   ArraySetAsSeries(bl, true);
   if(CopyBuffer(hBb, BASE_LINE, 1, 200, bm) != 200 ||
      CopyBuffer(hBb, UPPER_BAND, 1, 200, bu) != 200 ||
      CopyBuffer(hBb, LOWER_BAND, 1, 200, bl) != 200)
      return false;
   double s = 0;
   for(int i = 0; i < 200; i++)
     {
      if(bm[i] <= 0)
         return false;
      s += (bu[i] - bl[i]) / bm[i];
     }
   double mean = s / 200.0;
   double w0 = (bu[0] - bl[0]) / bm[0];
   return (w0 < mean);
  }

bool VolumeOk()
  {
   long v[];
   ArraySetAsSeries(v, true);
   if(CopyTickVolume(_Symbol, InpSignalTf, 1, 20, v) != 20)
      return false;
   double s = 0;
   for(int i = 0; i < 20; i++)
      s += (double)v[i];
   double mean = s / 20.0;
   return ((double)v[0] > InpVolMult * mean);
  }

bool FilterOk(const int d)
  {
   if(InpFilter == FILTER_NONE)
      return true;
   if(InpFilter == FILTER_EMA_H1 || InpFilter == FILTER_EMA_H4)
     {
      ENUM_TIMEFRAMES tf = (InpFilter == FILTER_EMA_H1) ? InpTfH1 : InpTfH4;
      int h = (InpFilter == FILTER_EMA_H1) ? hEma1 : hEma4;
      double e[];
      ArraySetAsSeries(e, true);
      if(CopyBuffer(h, 0, 1, 1, e) != 1)
         return false;
      double c = iClose(_Symbol, tf, 1);
      if(c <= 0)
         return false;
      return (d > 0) ? (c > e[0]) : (c < e[0]);
     }
   if(InpFilter == FILTER_ICHI_H4 || InpFilter == FILTER_IN_CLOUD_H4)
     {
      double top, bot, c4;
      if(!CloudH4(top, bot, c4))
         return false;
      if(InpFilter == FILTER_ICHI_H4)
         return (d > 0) ? (c4 > top) : (c4 < bot);
      return (c4 >= bot && c4 <= top);
     }
   if(InpFilter == FILTER_SQUEEZE)
      return SqueezeOk();
   return true;
  }

// evaluates the last CLOSED signal-TF bar (shift 1). Returns +1 / -1 / 0.
int GetSignal(double &atr, double &sh, double &sl)
  {
   atr = 0;
   GetSwings(sh, sl);
   double a[], r[];
   ArraySetAsSeries(a, true);
   ArraySetAsSeries(r, true);
   if(CopyBuffer(hAtr, 0, 1, 1, a) != 1 || CopyBuffer(hRsi, 0, 1, 2, r) != 2)
      return 0;
   atr = a[0];
   if(!(atr > 0))
      return 0;
   double r0 = r[0], r1 = r[1];                // r0 = bar i (shift 1), r1 = bar i-1
   double os = InpRsiOs, ob = 100.0 - InpRsiOs;
   double c1 = iClose(_Symbol, InpSignalTf, 1), c2 = iClose(_Symbol, InpSignalTf, 2);
   double hi = iHigh(_Symbol, InpSignalTf, 1), lo = iLow(_Symbol, InpSignalTf, 1);
   int d = 0;
   switch(InpEntry)
     {
      case ENTRY_RSI_INTO_ZONE:
         d = (r1 > os && r0 <= os) ? 1 : ((r1 < ob && r0 >= ob) ? -1 : 0);
         break;
      case ENTRY_RSI_CROSS_BACK:
         d = (r1 <= os && r0 > os) ? 1 : ((r1 >= ob && r0 < ob) ? -1 : 0);
         break;
      case ENTRY_SWEEP:
         if(sl > 0 && lo < sl && c1 > sl && r0 < 40.0)
            d = 1;
         else
            if(sh > 0 && hi > sh && c1 < sh && r0 > 60.0)
               d = -1;
         break;
      case ENTRY_BREAKOUT:
         if(sh > 0 && c1 > sh && c2 <= sh && r0 > 55.0)
            d = 1;
         else
            if(sl > 0 && c1 < sl && c2 >= sl && r0 < 45.0)
               d = -1;
         break;
      case ENTRY_BB_RSI:
        {
         double bu[], bl[];
         ArraySetAsSeries(bu, true);
         ArraySetAsSeries(bl, true);
         if(CopyBuffer(hBb, UPPER_BAND, 1, 1, bu) != 1 || CopyBuffer(hBb, LOWER_BAND, 1, 1, bl) != 1)
            return 0;
         d = (c1 < bl[0] && r0 <= os) ? 1 : ((c1 > bu[0] && r0 >= ob) ? -1 : 0);
         break;
        }
     }
   if(d == 0)
      return 0;
   if(!FilterOk(d))
      return 0;
   if(InpUseVolume && !VolumeOk())
      return 0;
   return d;
  }

//+------------------------------------------------------------------+
//| CSV log + basket finalisation                                    |
//+------------------------------------------------------------------+
void WriteCsv(const double profit, const int legs, const string reason)
  {
   if(!InpWriteCsv)
      return;
   string fn = "ZoneRecovery_" + _Symbol + "_" + IntegerToString((long)InpMagic) + ".csv";
   int h = FileOpen(fn, FILE_READ | FILE_WRITE | FILE_CSV | FILE_ANSI | FILE_SHARE_READ, ',');
   if(h == INVALID_HANDLE)
     {
      PrintFormat("ZR: cannot open %s (err %d)", fn, GetLastError());
      return;
     }
   if(FileSize(h) == 0)
      FileWrite(h, "open_time", "close_time", "dir", "legs", "lot1", "Z", "T", "target", "profit", "reason");
   FileSeek(h, 0, SEEK_END);
   FileWrite(h, TimeToString(g_openTime, TIME_DATE | TIME_SECONDS), TimeToString(TimeCurrent(), TIME_DATE | TIME_SECONDS),
             (g_dir > 0 ? "BUY" : "SELL"), legs, DoubleToString(g_lot1, 2),
             DoubleToString(g_Z, _Digits), DoubleToString(g_T, _Digits), DoubleToString(g_G, 2),
             DoubleToString(profit, 2), reason);
   FileClose(h);
  }

void Finalize(const string reason)
  {
   double profit = 0;
   int legs = 0;
   if(g_openTime > 0 && HistorySelect(g_openTime, TimeCurrent() + 3600))
     {
      for(int i = 0; i < HistoryDealsTotal(); i++)
        {
         ulong tk = HistoryDealGetTicket(i);
         if(tk == 0)
            continue;
         if(HistoryDealGetInteger(tk, DEAL_MAGIC) != InpMagic)
            continue;
         if(HistoryDealGetString(tk, DEAL_SYMBOL) != _Symbol)
            continue;
         long ty = HistoryDealGetInteger(tk, DEAL_TYPE);
         if(ty != DEAL_TYPE_BUY && ty != DEAL_TYPE_SELL)
            continue;
         profit += HistoryDealGetDouble(tk, DEAL_PROFIT) + HistoryDealGetDouble(tk, DEAL_COMMISSION)
                   + HistoryDealGetDouble(tk, DEAL_SWAP) + HistoryDealGetDouble(tk, DEAL_FEE);
         if(HistoryDealGetInteger(tk, DEAL_ENTRY) == DEAL_ENTRY_IN)
            legs++;
        }
     }
   if(legs == 0)
      legs = g_legsSeen;
   PrintFormat("ZR: basket closed, reason=%s legs=%d profit=%.2f", reason, legs, profit);
   WriteCsv(profit, legs, reason);
   ResetState();
  }

// close everything (idempotent: retried every tick until flat)
void CloseBasket(const string reason)
  {
   if(!g_closing)
     {
      g_closing = true;
      g_closeReason = reason;
      PrintFormat("ZR: closing basket, reason=%s", reason);
     }
   DeletePendings();
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      if(PositionGetSymbol(i) != _Symbol)
         continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      ulong t = PositionGetInteger(POSITION_TICKET);
      if(!trade.PositionClose(t))
         PrintFormat("ZR: close ticket %I64u failed, retcode %u", t, trade.ResultRetcode());
     }
   if(CountPositions() == 0)
     {
      DeletePendings();
      Finalize(g_closeReason);
     }
  }

//+------------------------------------------------------------------+
//| opening a basket                                                 |
//+------------------------------------------------------------------+
bool MarginTotal(const double &lots[], const int N, const int dir, const double U, const double D, double &need)
  {
   need = 0;
   for(int k = 0; k < N; k++)
     {
      int d = dir * ((k % 2) ? -1 : 1);
      double px = (d > 0) ? U : D, mg = 0;
      if(!OrderCalcMargin(d > 0 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL, _Symbol, lots[k], px, mg))
         return false;
      need += mg;
     }
   return true;
  }

bool OpenBasket(const int dir, const double atr, const double sh, const double sl)
  {
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK), bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   if(ask <= 0 || bid <= 0)
      return false;
   // zone width
   double Z;
   if(InpZoneMode == ZONE_RANGE)
     {
      double rg = (sh > 0 && sl > 0) ? (sh - sl) : 0;
      Z = (rg > 0) ? InpZoneRangeFrac * rg : 2.0 * atr;
      Z = MathMin(MathMax(Z, 0.5 * atr), 6.0 * atr);
     }
   else
      Z = InpZoneAtrMult * atr;
   double T = InpTpRatio * Z;
   int N = g_Nin;
   double P0 = (dir > 0) ? ask : bid;
   double U = (dir > 0) ? P0 : P0 + Z;
   double D = (dir > 0) ? P0 - Z : P0;

   double m[], Rm = 0, lots[];
   if(!BuildPlan(dir, U, D, T, N, m, Rm))
     {
      Print("ZR: plan failed (invalid prices / worst case <= 0) -> basket refused");
      return false;
     }
   double mppP = MoneyPerPrice(true), mppL = MoneyPerPrice(false);
   if(mppP <= 0 || mppL <= 0)
     {
      Print("ZR: tick value/size unavailable -> basket refused");
      return false;
     }
   double lot1;
   if(InpBase == BASE_RISK)
     {
      double riskMoney = AccountInfoDouble(ACCOUNT_EQUITY) * InpRiskPercent / 100.0;
      lot1 = NormLot(riskMoney / (Rm * mppL), true);
      if(lot1 < 0)
        {
         PrintFormat("ZR: risk-sized leg 1 (%.5f lots) outside min/max -> basket refused", riskMoney / (Rm * mppL));
         return false;
        }
     }
   else
     {
      lot1 = NormLot(InpBaseLots, false);
      if(lot1 < 0)
        {
         Print("ZR: BaseLots outside min/max -> basket refused");
         return false;
        }
     }
   if(!SizeLegs(lot1, m, N, lots))
      return false;
   if(InpCheckMargin)
     {
      double need = 0;
      if(!MarginTotal(lots, N, dir, U, D, need))
        {
         Print("ZR: OrderCalcMargin failed -> basket refused");
         return false;
        }
      double fr = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
      if(need > fr)
        {
         PrintFormat("ZR: ladder needs margin %.2f > free %.2f -> basket refused (no partial ladder)", need, fr);
         return false;
        }
     }

   // preliminary state (so a failure after the fill can still close cleanly)
   g_dir = dir; g_N = N; g_Z = Z; g_T = T; g_U = U; g_D = D; g_lot1 = lot1;
   g_G = lot1 * T * mppP;
   for(int k = 0; k < N; k++)
      g_lots[k] = lots[k];
   g_openTime = TimeCurrent();
   g_legsSeen = 1;
   g_closing = false;
   g_failLog = 0;

   bool ok = (dir > 0) ? trade.Buy(lot1, _Symbol, 0.0, 0.0, 0.0, "ZR0")
             : trade.Sell(lot1, _Symbol, 0.0, 0.0, 0.0, "ZR0");
   if(!ok)
     {
      PrintFormat("ZR: leg 1 failed, retcode %u (%s)", trade.ResultRetcode(), trade.ResultRetcodeDescription());
      ResetState();
      return false;
     }
   g_active = true;

   // actual fill -> levels (U = long entry / D = short entry), as in the backtest
   double fill = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      if(PositionGetSymbol(i) != _Symbol)
         continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      fill = PositionGetDouble(POSITION_PRICE_OPEN);
      break;
     }
   if(fill <= 0)
      fill = P0;
   g_U = (dir > 0) ? fill : fill + Z;
   g_D = (dir > 0) ? fill - Z : fill;
   double m2[], Rm2 = 0, lots2[];
   if(!BuildPlan(dir, g_U, g_D, T, N, m2, Rm2) || !SizeLegs(lot1, m2, N, lots2))
     {
      CloseBasket("size_fail");
      return false;
     }
   for(int k = 0; k < N; k++)
      g_lots[k] = lots2[k];
   SaveState();
   Print("ZR: basket open dir=", (dir > 0 ? "BUY" : "SELL"), " fill=", DoubleToString(fill, _Digits),
         " Z=", DoubleToString(Z, _Digits), " T=", DoubleToString(T, _Digits),
         " U=", DoubleToString(g_U, _Digits), " D=", DoubleToString(g_D, _Digits),
         " N=", N, " lot1=", DoubleToString(lot1, 2), " target=", DoubleToString(g_G, 2));
   return true;
  }

//+------------------------------------------------------------------+
//| ladder management                                                |
//+------------------------------------------------------------------+
// place the next leg: BUY/SELL STOP at its level; if price already crossed, market.
void EnsureNextLeg(const int legs)
  {
   if(FindPending() != 0)
      return;
   int nd = LegDir(legs);
   double lvl = (nd > 0) ? g_U : g_D;
   double lot = g_lots[legs];
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK), bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   if(InpCheckMargin)
     {
      double mg = 0;
      if(OrderCalcMargin(nd > 0 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL, _Symbol, lot, lvl, mg)
         && mg > AccountInfoDouble(ACCOUNT_MARGIN_FREE))
        {
         PrintFormat("ZR: margin %.2f for leg %d > free margin -> closing basket", mg, legs + 1);
         CloseBasket("margin");
         return;
        }
     }
   bool crossed = (nd > 0) ? (ask >= lvl) : (bid <= lvl);
   string cm = "ZR" + IntegerToString(legs);
   bool ok;
   if(crossed)
      ok = (nd > 0) ? trade.Buy(lot, _Symbol, 0.0, 0.0, 0.0, cm) : trade.Sell(lot, _Symbol, 0.0, 0.0, 0.0, cm);
   else
     {
      double px = NormalizeDouble(lvl, _Digits);
      ok = (nd > 0) ? trade.BuyStop(lot, px, _Symbol, 0.0, 0.0, ORDER_TIME_GTC, 0, cm)
           : trade.SellStop(lot, px, _Symbol, 0.0, 0.0, ORDER_TIME_GTC, 0, cm);
     }
   if(!ok)
     {
      uint rc = trade.ResultRetcode();
      if(rc == TRADE_RETCODE_NO_MONEY)
        {
         PrintFormat("ZR: no money for leg %d -> closing basket", legs + 1);
         CloseBasket("margin");
         return;
        }
      if(g_failLog < 10)   // throttle (INVALID_STOPS near the level is retried every tick)
        {
         g_failLog++;
         PrintFormat("ZR: leg %d order failed, retcode %u (%s), will retry", legs + 1, rc, trade.ResultRetcodeDescription());
        }
     }
  }

void ManageBasket()
  {
   if(g_closing)
     {
      CloseBasket(g_closeReason);
      return;
     }
   int legs = CountPositions();
   if(legs == 0)
     {
      if(TimeCurrent() - g_openTime < 5)
         return;                     // give a just-sent leg 1 a moment to show up
      DeletePendings();
      Finalize("closed_external");
      return;
     }
   if(legs > g_legsSeen)
      g_legsSeen = legs;

   // 1) basket target
   if(g_G > 0 && BasketNet() >= g_G)
     {
      CloseBasket("tp");
      return;
     }
   // 2) time stop
   if(InpTimeStopHours > 0 && (double)(TimeCurrent() - g_openTime) >= InpTimeStopHours * 3600.0)
     {
      CloseBasket("time");
      return;
     }
   // 3) basket stop: all N legs open and price reaches the level of leg N+1
   if(legs >= g_N)
     {
      int nd = LegDir(g_N);
      double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK), bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
      if((nd > 0 && ask >= g_U) || (nd < 0 && bid <= g_D))
         CloseBasket("stop");
      return;
     }
   // 4) keep the next leg armed
   EnsureNextLeg(legs);
  }

//+------------------------------------------------------------------+
//| entry gate                                                       |
//+------------------------------------------------------------------+
bool TimeOk()
  {
   if(!InpUseHours)
      return true;
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   int h = dt.hour;
   if(InpStartHour <= InpEndHour)
      return (h >= InpStartHour && h < InpEndHour);
   return (h >= InpStartHour || h < InpEndHour);
  }

void TryEnter()
  {
   if(!TimeOk())
      return;
   if(InpMaxSpreadPts > 0)
     {
      long sp = SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
      if(sp > InpMaxSpreadPts)
         return;
     }
   double atr, sh, sl;
   int d = GetSignal(atr, sh, sl);
   if(d == 0)
      return;
   OpenBasket(d, atr, sh, sl);
  }

//+------------------------------------------------------------------+
//| recovery after restart                                           |
//+------------------------------------------------------------------+
void Recover()
  {
   int legs = CountPositions();
   if(legs == 0)
     {
      DeletePendings();
      if(LoadState())
        {
         Print("ZR: basket was closed while the EA was offline; logging it");
         g_legsSeen = 0;
         Finalize("closed_offline");
        }
      else
         GlobalVariablesDeleteAll(g_pfx);
      return;
     }
   if(LoadState())
     {
      g_active = true;
      g_closing = false;
      g_legsSeen = legs;
      Print("ZR: recovered basket dir=", (g_dir > 0 ? "BUY" : "SELL"), " legs=", legs, "/", g_N,
            " U=", DoubleToString(g_U, _Digits), " D=", DoubleToString(g_D, _Digits),
            " target=", DoubleToString(g_G, 2));
      return;
     }
   // positions with our magic but no saved state: cannot manage them safely
   Print("ZR: positions with this magic found but no saved ladder state -> closing them");
   g_active = true;
   g_closing = true;
   g_closeReason = "unrecoverable_state";
   g_N = 1;
   g_dir = 1;
   g_openTime = TimeCurrent();
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      if(PositionGetSymbol(i) != _Symbol)
         continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      datetime pt = (datetime)PositionGetInteger(POSITION_TIME);
      if(pt < g_openTime)
         g_openTime = pt;
     }
   g_legsSeen = legs;
  }

//+------------------------------------------------------------------+
//| events                                                           |
//+------------------------------------------------------------------+
int OnInit()
  {
   ENUM_ACCOUNT_MARGIN_MODE mm = (ENUM_ACCOUNT_MARGIN_MODE)AccountInfoInteger(ACCOUNT_MARGIN_MODE);
   if(mm != ACCOUNT_MARGIN_MODE_RETAIL_HEDGING)
     {
      Print("ZoneRecoveryMTF refuses to run: the account is not a HEDGING account (ACCOUNT_MARGIN_MODE = ",
            EnumToString(mm), "). The ladder holds long and short legs on the same symbol at once, ",
            "which a netting/exchange account would merge into a single net position.");
      return INIT_FAILED;
     }
   if(InpSwingK < 1 || InpRsiPeriod < 2 || InpAtrPeriod < 1 || InpZoneAtrMult <= 0 || InpTpRatio <= 0)
     {
      Print("ZR: invalid input parameters");
      return INIT_PARAMETERS_INCORRECT;
     }
   if(!InpAllowRealAccount && (ENUM_ACCOUNT_TRADE_MODE)AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL)
     {
      Print("ZR: refusing a REAL account. The backtest research (../RESULTS.md) found no out-of-sample edge; ",
            "set InpAllowRealAccount=true only if you accept that.");
      return INIT_FAILED;
     }
   g_Nin = MathMax(1, MathMin(MAX_LEGS, InpMaxLegs));
   g_pfx  = "ZRB_" + IntegerToString((long)InpMagic) + "_" + _Symbol + "_";
   g_cpfx = "ZRC_" + IntegerToString((long)InpMagic) + "_" + _Symbol + "_";

   hRsi  = iRSI(_Symbol, InpSignalTf, InpRsiPeriod, PRICE_CLOSE);
   hAtr  = iATR(_Symbol, InpSignalTf, InpAtrPeriod);
   hBb   = iBands(_Symbol, InpSignalTf, InpBbPeriod, 0, InpBbDev, PRICE_CLOSE);
   hEma1 = iMA(_Symbol, InpTfH1, 200, 0, MODE_EMA, PRICE_CLOSE);
   hEma4 = iMA(_Symbol, InpTfH4, 200, 0, MODE_EMA, PRICE_CLOSE);
   if(hRsi == INVALID_HANDLE || hAtr == INVALID_HANDLE || hBb == INVALID_HANDLE ||
      hEma1 == INVALID_HANDLE || hEma4 == INVALID_HANDLE)
     {
      Print("ZR: failed to create indicator handles, err ", GetLastError());
      return INIT_FAILED;
     }

   trade.SetExpertMagicNumber(InpMagic);
   trade.SetDeviationInPoints(InpDeviation);
   trade.SetTypeFillingBySymbol(_Symbol);

   // kill-switch state
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   if(InpClearKill)
     {
      GlobalVariableSet(g_cpfx + "KILL", 0);
      g_peak = eq;
      GlobalVariableSet(g_cpfx + "PEAK", g_peak);
     }
   g_killed = (GlobalVariableCheck(g_cpfx + "KILL") && GlobalVariableGet(g_cpfx + "KILL") > 0);
   g_peak = GlobalVariableCheck(g_cpfx + "PEAK") ? MathMax(GlobalVariableGet(g_cpfx + "PEAK"), eq) : eq;
   if(g_killed)
      Print("ZR: KILL SWITCH is active (equity drawdown limit hit earlier). No new baskets until InpClearKill=true.");

   ArrayInitialize(g_lots, 0.0);
   Recover();
   g_lastBar = iTime(_Symbol, InpSignalTf, 0);   // act only on the NEXT new bar
   PrintFormat("ZR: init ok on %s, signal TF %s, N=%d, entry=%s, filter=%s",
               _Symbol, EnumToString(InpSignalTf), g_Nin, EnumToString(InpEntry), EnumToString(InpFilter));
   return INIT_SUCCEEDED;
  }

void OnDeinit(const int reason)
  {
   if(g_cpfx != "")
      GlobalVariableSet(g_cpfx + "PEAK", g_peak);
   if(g_active)
      Print("ZR: EA removed while a basket is open; state saved, it will be recovered on next start.");
   if(hRsi != INVALID_HANDLE)  IndicatorRelease(hRsi);
   if(hAtr != INVALID_HANDLE)  IndicatorRelease(hAtr);
   if(hBb != INVALID_HANDLE)   IndicatorRelease(hBb);
   if(hEma1 != INVALID_HANDLE) IndicatorRelease(hEma1);
   if(hEma4 != INVALID_HANDLE) IndicatorRelease(hEma4);
  }

void OnTick()
  {
   datetime bar = iTime(_Symbol, InpSignalTf, 0);
   bool isNew = (bar != 0 && bar != g_lastBar);
   if(isNew)
     {
      g_lastBar = bar;
      GlobalVariableSet(g_cpfx + "PEAK", g_peak);
     }

   // equity peak / drawdown kill switch
   if(!g_killed)
     {
      double eq = AccountInfoDouble(ACCOUNT_EQUITY);
      if(eq > g_peak)
         g_peak = eq;
      if(InpKillDdPercent > 0 && g_peak > 0 && (g_peak - eq) / g_peak * 100.0 >= InpKillDdPercent)
        {
         g_killed = true;
         GlobalVariableSet(g_cpfx + "KILL", 1);
         PrintFormat("ZR: KILL SWITCH: equity %.2f is %.2f%% below peak %.2f. Closing all, trading stopped.",
                     eq, (g_peak - eq) / g_peak * 100.0, g_peak);
         if(g_active)
            CloseBasket("killswitch");
         return;
        }
     }

   if(g_active)
     {
      ManageBasket();
      return;                       // a bar that opens while a basket is live is not a new decision point
     }
   if(!isNew || g_killed)
      return;
   TryEnter();
  }
//+------------------------------------------------------------------+
