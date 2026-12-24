"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  BarChart3,
  Users,
  CheckCircle2,
  Phone,
  Euro,
  TrendingUp,
  Calendar,
  AlertCircle,
  Lock,
  Loader2,
  RefreshCw,
  Sun,
  Moon,
  Eye,
  EyeOff,
  LogOut,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  DollarSign,
  Target,
  Trash2,
  Mail,
} from "lucide-react";
import {
  parseSalesReport,
  aggregateSalesReports,
  type SalesReport,
} from "@/lib/sales-parser";
import { supabase } from "@/lib/supabase";
import type { Session } from "@supabase/supabase-js";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from "recharts";

/* ── Types ──────────────────────────────────────────── */
interface KPI {
  totalResponses: number;
  qualifiedCount: number;
  totalCalls: number;
  totalSpend: number;
  spendIsEstimated: boolean;
  costPerResponse: number;
  costPerQualified: number;
  costPerCall: number;
  qualRate: number;
  callRate: number;
}

interface DailyRow {
  date: string;
  responses: number;
  qualified: number;
  calls: number;
  spend: number;
}

interface FunnelStep {
  label: string;
  value: number;
}

interface UpcomingEvent {
  time: string;
  name: string;
  email: string;
}

interface UpcomingGroup {
  date: string;
  label: string;
  events: UpcomingEvent[];
}

interface MetaAdRow {
  ad_id: string;
  ad_name: string;
  campaign_name: string;
  spend: number;
  impressions: number;
  clicks: number;
  ctr: number;
  conversions: number;
  cost_per_conversion: number | null;
}

interface DashboardData {
  range: { since: string; until: string };
  rangeDays: number;
  metaConnected: boolean;
  kpi: KPI;
  daily: DailyRow[];
  funnel: FunnelStep[];
  upcoming?: { groups: UpcomingGroup[]; total: number; error: string | null };
  adPerformance: {
    id: string; name: string; responses: number; qualified: number; calls: number;
    adSets: {
      id: string; name: string; responses: number; qualified: number; calls: number;
      ads: { id: string; name: string; responses: number; qualified: number; calls: number }[];
    }[];
  }[];
  metaAds: { rows: MetaAdRow[]; error: string | null };
  errors: Record<string, string | null>;
}

/* ── DB Sales Report type ──────────────────────────── */
interface DbSalesReport {
  id: string;
  date: string;
  raw_text: string;
  call_performance: SalesReport["callPerformance"];
  sales_performance: SalesReport["salesPerformance"];
  total_revenue: number;
  breakdown: SalesReport["breakdown"];
}

function dbToSalesReport(db: DbSalesReport): SalesReport {
  return {
    date: db.date,
    rawText: db.raw_text,
    parsedAt: "",
    callPerformance: db.call_performance,
    salesPerformance: db.sales_performance,
    totalRevenue: db.total_revenue,
    breakdown: db.breakdown,
  };
}

/* ── Helpers ────────────────────────────────────────── */
const fmt = (n: number) =>
  n.toLocaleString("de-DE", { maximumFractionDigits: 0 });
const fmtEur = (n: number) =>
  n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const fmtPct = (n: number) => `${n.toFixed(1)} %`;

const RANGE_OPTIONS = [
  { days: "1", label: "Heute" },
  { days: "-1", label: "Gestern" },
  { days: "3", label: "3 Tage" },
  { days: "7", label: "7 Tage" },
  { days: "30", label: "30 Tage" },
  { days: "90", label: "90 Tage" },
];

/* ── Particle Background ────────────────────────────── */
function ParticleBackground({ theme }: { theme: "dark" | "light" }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    const mouse = { x: -9999, y: -9999 };

    const particles: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      opacity: number;
    }[] = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const handleMouse = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };
    window.addEventListener("mousemove", handleMouse);

    // 150 particles
    for (let i = 0; i < 150; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.5,
        size: Math.random() * 2.5 + 0.5,
        opacity: Math.random() * 0.6 + 0.15,
      });
    }

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const isLight = theme === "light";
      const rgb = isLight ? "79, 70, 229" : "129, 140, 248";

      // Draw mouse glow
      if (mouse.x > 0 && mouse.y > 0) {
        const grad = ctx.createRadialGradient(
          mouse.x,
          mouse.y,
          0,
          mouse.x,
          mouse.y,
          150
        );
        grad.addColorStop(0, `rgba(${rgb}, ${isLight ? 0.08 : 0.12})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(mouse.x - 150, mouse.y - 150, 300, 300);
      }

      particles.forEach((p) => {
        // Mouse repulsion
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 130 && dist > 0) {
          const force = ((130 - dist) / 130) * 1.2;
          p.vx += (dx / dist) * force * 0.3;
          p.vy += (dy / dist) * force * 0.3;
        }

        // Dampen velocity
        p.vx *= 0.98;
        p.vy *= 0.98;

        // Base drift
        p.vx += (Math.random() - 0.5) * 0.02;
        p.vy += (Math.random() - 0.5) * 0.02;

        // Clamp speed
        const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (speed > 2) {
          p.vx = (p.vx / speed) * 2;
          p.vy = (p.vy / speed) * 2;
        }

        p.x += p.vx;
        p.y += p.vy;

        // Wrap around
        if (p.x < -10) p.x = canvas.width + 10;
        if (p.x > canvas.width + 10) p.x = -10;
        if (p.y < -10) p.y = canvas.height + 10;
        if (p.y > canvas.height + 10) p.y = -10;

        // Glow near mouse
        const mouseDist = Math.sqrt(
          (p.x - mouse.x) ** 2 + (p.y - mouse.y) ** 2
        );
        const glowBoost = mouseDist < 200 ? (200 - mouseDist) / 200 : 0;
        const drawOpacity = Math.min(p.opacity + glowBoost * 0.5, 1);
        const drawSize = p.size + glowBoost * 1.5;

        ctx.beginPath();
        ctx.arc(p.x, p.y, drawSize, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${drawOpacity * (isLight ? 0.6 : 1)})`;
        ctx.fill();
      });

      // Connection lines
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(${rgb}, ${(isLight ? 0.08 : 0.1) * (1 - dist / 120)})`;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }

      animId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handleMouse);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none"
      style={{ zIndex: 0 }}
    />
  );
}

/* ── Date Range Picker (Reiseseiten-Stil) ──────────── */
const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const MONTH_NAMES = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  const d = new Date(year, month, 1).getDay();
  return d === 0 ? 6 : d - 1; // Mo=0 ... So=6
}

function toDateStr(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function DateRangePicker({
  from,
  to,
  onSelect,
  theme,
}: {
  from: string;
  to: string;
  onSelect: (from: string, to: string) => void;
  theme: "dark" | "light";
}) {
  const [open, setOpen] = useState(false);
  const [pickStart, setPickStart] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // Show two months: current month and next
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setPickStart(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(viewYear - 1); }
    else setViewMonth(viewMonth - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(viewYear + 1); }
    else setViewMonth(viewMonth + 1);
  };

  const handleDayClick = (dateStr: string) => {
    if (!pickStart) {
      // First click: set start
      setPickStart(dateStr);
    } else {
      // Second click: set range and close
      let f = pickStart;
      let t = dateStr;
      if (f > t) [f, t] = [t, f]; // swap if backwards
      setPickStart(null);
      setOpen(false);
      onSelect(f, t);
    }
  };

  const isInRange = (dateStr: string): boolean => {
    if (pickStart && hovered) {
      const a = pickStart < hovered ? pickStart : hovered;
      const b = pickStart < hovered ? hovered : pickStart;
      return dateStr >= a && dateStr <= b;
    }
    if (from && to) return dateStr >= from && dateStr <= to;
    return false;
  };

  const isStart = (dateStr: string): boolean => {
    if (pickStart) return dateStr === pickStart;
    return dateStr === from;
  };

  const isEnd = (dateStr: string): boolean => {
    if (pickStart && hovered) {
      const a = pickStart < hovered ? pickStart : hovered;
      const b = pickStart < hovered ? hovered : pickStart;
      return dateStr === b;
    }
    return dateStr === to;
  };

  const renderMonth = (year: number, month: number) => {
    const daysCount = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfWeek(year, month);
    const cells: React.ReactNode[] = [];

    // Empty cells before first day
    for (let i = 0; i < firstDay; i++) {
      cells.push(<div key={`empty-${i}`} className="w-9 h-9" />);
    }

    for (let d = 1; d <= daysCount; d++) {
      const dateStr = toDateStr(year, month, d);
      const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());
      const inRange = isInRange(dateStr);
      const start = isStart(dateStr);
      const end = isEnd(dateStr);
      const isToday = dateStr === todayStr;

      cells.push(
        <button
          key={d}
          type="button"
          onClick={() => handleDayClick(dateStr)}
          onMouseEnter={() => setHovered(dateStr)}
          className={`w-9 h-9 text-sm rounded-lg relative transition-all
            ${start || end
              ? "bg-blue-600 text-white font-semibold z-10"
              : inRange
                ? theme === "dark"
                  ? "bg-blue-600/20 text-blue-300"
                  : "bg-blue-100 text-blue-800"
                : isToday
                  ? "font-semibold text-blue-500"
                  : "text-content hover:bg-surface-raised"
            }
          `}
        >
          {d}
        </button>
      );
    }

    return (
      <div className="w-[280px]">
        <div className="text-center text-sm font-semibold text-content mb-3">
          {MONTH_NAMES[month]} {year}
        </div>
        <div className="grid grid-cols-7 gap-0.5 mb-1">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="w-9 h-7 flex items-center justify-center text-xs text-content-muted font-medium">
              {wd}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {cells}
        </div>
      </div>
    );
  };

  // Second month
  const month2 = viewMonth === 11 ? 0 : viewMonth + 1;
  const year2 = viewMonth === 11 ? viewYear + 1 : viewYear;

  // Format display
  const formatDate = (d: string) => {
    if (!d) return "";
    const [y, m, day] = d.split("-");
    return `${day}.${m}.${y}`;
  };

  const displayText = from && to
    ? `${formatDate(from)} — ${formatDate(to)}`
    : from
      ? `${formatDate(from)} — ...`
      : "Zeitraum wählen";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen(!open);
          if (!open) {
            setPickStart(null);
            setHovered(null);
            // Set view to current "from" month or current month
            if (from) {
              const [y, m] = from.split("-").map(Number);
              setViewYear(y);
              setViewMonth(m - 1);
            } else {
              setViewYear(today.getFullYear());
              setViewMonth(today.getMonth());
            }
          }
        }}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
          from && to
            ? "bg-blue-600 text-white"
            : "bg-surface-card text-content-secondary hover:bg-surface-raised border border-edge"
        }`}
      >
        <Calendar className="w-4 h-4" />
        {displayText}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 z-50 p-5 rounded-2xl border shadow-2xl"
          style={{
            background: theme === "dark" ? "#1e293b" : "#ffffff",
            borderColor: theme === "dark" ? "#334155" : "#e2e8f0",
          }}
          onMouseLeave={() => setHovered(null)}
        >
          {/* Hint */}
          <div className="text-xs text-content-muted mb-3 text-center">
            {pickStart
              ? "Enddatum wählen"
              : "Startdatum wählen"}
          </div>

          <div className="flex gap-6 items-start">
            {/* Prev arrow */}
            <button
              type="button"
              onClick={prevMonth}
              className="mt-0.5 p-1 rounded-lg hover:bg-surface-raised text-content-secondary transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Month 1 */}
            {renderMonth(viewYear, viewMonth)}

            {/* Month 2 */}
            {renderMonth(year2, month2)}

            {/* Next arrow */}
            <button
              type="button"
              onClick={nextMonth}
              className="mt-0.5 p-1 rounded-lg hover:bg-surface-raised text-content-secondary transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Quick actions */}
          <div className="flex gap-2 mt-4 pt-3 border-t border-edge justify-end">
            {from && to && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setPickStart(null);
                  onSelect("", "");
                }}
                className="text-xs text-content-muted hover:text-content transition-colors"
              >
                Zurücksetzen
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Theme Toggle Button ────────────────────────────── */
function ThemeToggle({
  theme,
  onToggle,
  className = "",
}: {
  theme: "dark" | "light";
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      onClick={onToggle}
      className={`p-2 rounded-xl border border-edge hover:bg-surface-raised transition-all ${className}`}
      title={theme === "dark" ? "Light Mode" : "Dark Mode"}
    >
      {theme === "dark" ? (
        <Sun className="w-[18px] h-[18px] text-amber-400" />
      ) : (
        <Moon className="w-[18px] h-[18px] text-indigo-500" />
      )}
    </button>
  );
}

/* ── Main Component ─────────────────────────────────── */
export default function Dashboard() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [selectedDays, setSelectedDays] = useState("30");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [showPw, setShowPw] = useState(false);
  const [defaultBudget, setDefaultBudget] = useState("750");
  const [dailyBudgets, setDailyBudgets] = useState<Record<string, string>>({});
  const [showBudgetEditor, setShowBudgetEditor] = useState(false);
  const [activeTab, setActiveTab] = useState<"dashboard" | "sales">("dashboard");
  const [salesReports, setSalesReports] = useState<SalesReport[]>([]);
  const [salesInput, setSalesInput] = useState("");
  const [salesPreview, setSalesPreview] = useState<SalesReport | null>(null);
  const [salesError, setSalesError] = useState<string | null>(null);
  const [salesSuccess, setSalesSuccess] = useState<string | null>(null);
  const [salesDbLoading, setSalesDbLoading] = useState(false);
  const [upcomingData, setUpcomingData] = useState<{
    groups: UpcomingGroup[]; total: number; error: string | null;
  } | null>(null);

  /* ── Supabase Auth Session ──────────────────────── */
  useEffect(() => {
    // Check existing session
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setAuthLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, s) => {
        setSession(s);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  /* ── Theme & Budget aus localStorage laden ────── */
  useEffect(() => {
    try {
      const saved = localStorage.getItem("dsu-theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
    } catch {}
    try {
      const savedDefault = localStorage.getItem("dsu-default-budget");
      if (savedDefault) setDefaultBudget(savedDefault);
      const savedDaily = localStorage.getItem("dsu-daily-budgets");
      if (savedDaily) setDailyBudgets(JSON.parse(savedDaily));
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("dsu-theme", theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem("dsu-default-budget", defaultBudget);
    } catch {}
  }, [defaultBudget]);

  useEffect(() => {
    try {
      localStorage.setItem("dsu-daily-budgets", JSON.stringify(dailyBudgets));
    } catch {}
  }, [dailyBudgets]);

  const toggleTheme = () =>
    setTheme((t) => (t === "dark" ? "light" : "dark"));

  /* ── Upcoming Calls lazy laden ─────────────────── */
  const fetchUpcoming = useCallback(async (accessToken: string) => {
    try {
      const res = await fetch("/api/dashboard/upcoming", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setUpcomingData(json);
      }
    } catch {
      // Upcoming-Fehler sind nicht kritisch
    }
  }, []);

  /* ── Load Sales Reports from Supabase ──────────── */
  const loadSalesReports = useCallback(async (accessToken: string) => {
    setSalesDbLoading(true);
    try {
      const res = await fetch("/api/sales-reports", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        const reports: SalesReport[] = (json.reports || []).map(dbToSalesReport);
        setSalesReports(reports);
      }
    } catch {
      // Sales reports load failure is non-critical
    } finally {
      setSalesDbLoading(false);
    }
  }, []);

  /* ── Login ──────────────────────────────────────── */
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setError(null);

    const { error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) {
      setError(authError.message === "Invalid login credentials"
        ? "Falsche E-Mail oder Passwort"
        : authError.message);
      setLoginLoading(false);
      return;
    }
    setLoginLoading(false);
  };

  /* ── Logout ──────────────────────────────────────── */
  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setData(null);
    setError(null);
    setSalesReports([]);
  };

  /* ── Data Fetching ───────────────────────────────── */
  const fetchData = useCallback(
    async (days: string, from?: string, to?: string) => {
      if (!session?.access_token) return;

      /* Sofort gecachte Daten anzeigen (SWR) */
      const cacheKey = from && to
        ? `dsu-cache|range:${from}:${to}`
        : `dsu-cache|days:${days || "30"}`;
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const { data: cached, ts } = JSON.parse(raw);
          if (Date.now() - ts < 30 * 60 * 1000 && cached) {
            setData(cached); // Sofort anzeigen
          }
        }
      } catch {}

      setDataLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (defaultBudget) params.set("defaultBudget", defaultBudget);
        // Per-Day Budget Overrides mitsenden
        const budgetOverrides: Record<string, number> = {};
        for (const [d, amt] of Object.entries(dailyBudgets)) {
          if (amt !== "") budgetOverrides[d] = Number(amt);
        }
        if (Object.keys(budgetOverrides).length > 0) {
          params.set("dailyBudgets", JSON.stringify(budgetOverrides));
        }
        if (from && to) {
          params.set("from", from);
          params.set("to", to);
        } else {
          params.set("days", days);
        }
        const res = await fetch(`/api/dashboard?${params}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (res.status === 401) {
          // Token expired – sign out
          await supabase.auth.signOut();
          setSession(null);
          setError("Session abgelaufen, bitte erneut anmelden");
          return;
        }
        if (!res.ok) throw new Error(`API Fehler ${res.status}`);
        const json = await res.json();
        setData(json);
        /* Frische Daten in Client-Cache schreiben */
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ data: json, ts: Date.now() }));
        } catch {}
      } catch (err) {
        setError(err instanceof Error ? err.message : "Fehler beim Laden");
      } finally {
        setDataLoading(false);
      }
    },
    [session?.access_token, defaultBudget, dailyBudgets]
  );

  /* ── Auto-load data + sales on session ──────────── */
  const initialLoadDone = useRef(false);
  useEffect(() => {
    if (!session || initialLoadDone.current) return;
    initialLoadDone.current = true;
    fetchData(selectedDays);
    loadSalesReports(session.access_token);
    fetchUpcoming(session.access_token);
  }, [session, fetchData, selectedDays, loadSalesReports, fetchUpcoming]);

  const handleRangeChange = (days: string) => {
    setSelectedDays(days);
    setShowCustom(false);
    fetchData(days);
  };

  /* ── Auto-Refresh alle 5 Minuten ──────────────────── */
  useEffect(() => {
    if (!session) return;
    const id = setInterval(
      () => {
        if (showCustom) fetchData("", customFrom, customTo);
        else fetchData(selectedDays);
      },
      5 * 60 * 1000
    );
    return () => clearInterval(id);
  }, [session, selectedDays, showCustom, customFrom, customTo, fetchData]);

  /* ── Sales Report Handlers ──────────────────────── */
  const handleParseSales = () => {
    setSalesError(null);
    setSalesSuccess(null);
    const parsed = parseSalesReport(salesInput);
    if (!parsed) {
      setSalesError("Report konnte nicht geparst werden. Bitte Format pruefen.");
      setSalesPreview(null);
      return;
    }
    setSalesPreview(parsed);
  };

  const handleSaveSales = async () => {
    if (!salesPreview || !session?.access_token) return;
    setSalesDbLoading(true);
    try {
      const res = await fetch("/api/sales-reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          date: salesPreview.date,
          raw_text: salesPreview.rawText,
          call_performance: salesPreview.callPerformance,
          sales_performance: salesPreview.salesPerformance,
          total_revenue: salesPreview.totalRevenue,
          breakdown: salesPreview.breakdown,
        }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Fehler beim Speichern");
      }
      // Refresh from DB
      await loadSalesReports(session.access_token);
      setSalesInput("");
      setSalesPreview(null);
      setSalesSuccess(`Report fuer ${salesPreview.date} gespeichert!`);
      setTimeout(() => setSalesSuccess(null), 3000);
    } catch (err) {
      setSalesError(err instanceof Error ? err.message : "Fehler beim Speichern");
    } finally {
      setSalesDbLoading(false);
    }
  };

  const handleDeleteSalesReport = async (date: string) => {
    if (!session?.access_token) return;
    try {
      const res = await fetch(`/api/sales-reports?date=${date}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        await loadSalesReports(session.access_token);
      }
    } catch {}
  };

  /* ── Chart Colors (theme-aware) ──────────────────── */
  const chart = {
    grid: theme === "dark" ? "#334155" : "#e2e8f0",
    axis: theme === "dark" ? "#64748b" : "#94a3b8",
    tooltipBg: theme === "dark" ? "#1e293b" : "#ffffff",
    tooltipBorder: theme === "dark" ? "#475569" : "#e2e8f0",
    tooltipText: theme === "dark" ? "#f1f5f9" : "#0f172a",
  };

  /* ── Auth Loading ───────────────────────────────── */
  if (authLoading) {
    return (
      <div className="min-h-screen login-gradient-bg flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
      </div>
    );
  }

  /* ── Login Screen ────────────────────────────────── */
  if (!session) {
    return (
      <div className="min-h-screen login-gradient-bg flex items-center justify-center p-4 relative overflow-hidden">
        <ParticleBackground theme={theme} />

        {/* Theme Toggle */}
        <ThemeToggle
          theme={theme}
          onToggle={toggleTheme}
          className="fixed top-5 right-5 z-20 bg-surface-card/60 backdrop-blur-sm"
        />

        <form
          onSubmit={handleLogin}
          className="login-card relative z-10 backdrop-blur-xl border rounded-3xl p-10 w-full max-w-sm space-y-7 hover:border-indigo-500/40 transition-colors"
          style={{
            background:
              theme === "dark"
                ? "rgba(30, 41, 59, 0.55)"
                : "rgba(255, 255, 255, 0.85)",
            borderColor:
              theme === "dark"
                ? "rgba(99, 102, 241, 0.2)"
                : "rgba(99, 102, 241, 0.15)",
          }}
        >
          <div className="text-center">
            <div className="login-icon inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-indigo-500/20 mb-5">
              <Lock className="w-8 h-8 text-indigo-400" />
            </div>
            <h1 className="text-2xl font-bold text-content">DSU Dashboard</h1>
            <p className="text-sm text-content-muted mt-2">
              Anmelden um fortzufahren
            </p>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-muted" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-Mail"
                className="login-input w-full pl-10 pr-4 py-3.5 rounded-xl text-content placeholder-content-muted focus:outline-none transition-all"
                style={{
                  background:
                    theme === "dark"
                      ? "rgba(51, 65, 85, 0.5)"
                      : "rgba(255, 255, 255, 0.7)",
                }}
                autoComplete="email"
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-muted" />
              <input
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Passwort"
                className="login-input w-full pl-10 pr-12 py-3.5 rounded-xl text-content placeholder-content-muted focus:outline-none transition-all"
                style={{
                  background:
                    theme === "dark"
                      ? "rgba(51, 65, 85, 0.5)"
                      : "rgba(255, 255, 255, 0.7)",
                }}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-content-muted hover:text-content transition-colors"
              >
                {showPw ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-red-400 text-sm text-center font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loginLoading || !email || !password}
            className="login-btn w-full py-4 text-white font-bold text-base rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loginLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              "Anmelden"
            )}
          </button>
        </form>
      </div>
    );
  }

  /* ── Dashboard (authed but data still loading) ──── */
  if (!data) {
    return (
      <div className="min-h-screen bg-surface text-content">
        <header className="border-b border-edge bg-surface-card/80 backdrop-blur-sm sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-600/20 flex items-center justify-center">
                <BarChart3 className="w-5 h-5 text-blue-500" />
              </div>
              <div>
                <h1 className="text-lg font-semibold">DSU Dashboard</h1>
                <p className="text-xs text-content-secondary">Daten werden geladen...</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <button
                onClick={handleLogout}
                className="p-2 rounded-xl border border-edge hover:bg-surface-raised transition-all text-content-secondary hover:text-red-500"
                title="Abmelden"
              >
                <LogOut className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>
        </header>
        <div className="flex items-center justify-center py-32">
          {error ? (
            <div className="text-center space-y-4">
              <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
              <p className="text-red-500">{error}</p>
              <button
                onClick={() => fetchData(selectedDays)}
                className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                Erneut versuchen
              </button>
            </div>
          ) : (
            <div className="text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-blue-500 mx-auto" />
              <p className="text-content-muted text-sm">Dashboard wird geladen...</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ── Datums-Range fuer Budget-Editor ──────────────── */
  const rangeDates: string[] = [];
  {
    const [sy, sm, sd] = data.range.since.split("-").map(Number);
    const [ey, em, ed] = data.range.until.split("-").map(Number);
    const cur = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed);
    while (cur <= end) {
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, "0");
      const d = String(cur.getDate()).padStart(2, "0");
      rangeDates.push(`${y}-${m}-${d}`);
      cur.setDate(cur.getDate() + 1);
    }
    rangeDates.reverse(); // neueste zuerst
  }

  /* ── Dashboard ────────────────────────────────────── */
  const { kpi, daily, funnel, metaAds, errors } = data;
  const upcoming = upcomingData ?? data.upcoming ?? { groups: [], total: 0, error: null };
  const hasErrors = Object.values(errors).some(Boolean);

  // Sales data for current range
  const salesInRange = salesReports.filter(
    (r) => r.date >= data.range.since && r.date <= data.range.until
  );
  const salesAgg = aggregateSalesReports(salesInRange);
  const totalCloses = salesAgg.totalCloses;
  const costPerClose =
    totalCloses > 0 ? kpi.totalSpend / totalCloses : 0;
  const roas =
    kpi.totalSpend > 0 ? salesAgg.totalRevenue / kpi.totalSpend : 0;

  return (
    <div className="min-h-screen bg-surface text-content">
      {/* Header */}
      <header className="border-b border-edge bg-surface-card/80 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600/20 flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-blue-500" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">DSU Dashboard</h1>
              <p className="text-xs text-content-secondary">
                {data.range.since} — {data.range.until}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-content-muted hidden sm:inline">
              {session.user.email}
            </span>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <button
              onClick={() =>
                showCustom
                  ? fetchData("", customFrom, customTo)
                  : fetchData(selectedDays)
              }
              disabled={dataLoading}
              className="p-2 rounded-xl border border-edge hover:bg-surface-raised transition-all text-content-secondary hover:text-content"
              title="Aktualisieren"
            >
              <RefreshCw
                className={`w-[18px] h-[18px] ${dataLoading ? "animate-spin" : ""}`}
              />
            </button>
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl border border-edge hover:bg-surface-raised transition-all text-content-secondary hover:text-red-500"
              title="Abmelden"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      {/* Loading Bar beim Daten-Refresh */}
      {dataLoading && data && (
        <div className="fixed top-[65px] left-0 right-0 z-40">
          <div className="h-1 w-full overflow-hidden" style={{ background: theme === "dark" ? "rgba(30,41,59,0.5)" : "rgba(226,232,240,0.5)" }}>
            <div
              className="h-full rounded-full"
              style={{
                background: "linear-gradient(90deg, #3b82f6, #6366f1, #3b82f6)",
                backgroundSize: "200% 100%",
                animation: "loadingBar 1.5s ease-in-out infinite",
                width: "40%",
              }}
            />
          </div>
        </div>
      )}
      <style>{`
        @keyframes loadingBar {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(350%); }
        }
      `}</style>

      <main className={`max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 transition-opacity duration-300 ${dataLoading && data ? "opacity-50 pointer-events-none" : "opacity-100"}`}>
        {/* Tab Bar */}
        <div className="flex gap-1 p-1 bg-surface-card border border-edge rounded-xl w-fit">
          <button
            onClick={() => setActiveTab("dashboard")}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === "dashboard"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-content-secondary hover:text-content hover:bg-surface-raised"
            }`}
          >
            Dashboard
          </button>
          <button
            onClick={() => setActiveTab("sales")}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
              activeTab === "sales"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-content-secondary hover:text-content hover:bg-surface-raised"
            }`}
          >
            <ClipboardPaste className="w-4 h-4" />
            Sales Reports
            {salesReports.length > 0 && (
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                activeTab === "sales"
                  ? "bg-white/20"
                  : "bg-blue-600/20 text-blue-500"
              }`}>
                {salesReports.length}
              </span>
            )}
          </button>
        </div>

        {activeTab === "dashboard" && (<>
        {/* Zeitfilter */}
        <div className="flex flex-wrap items-center gap-2">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.days}
              onClick={() => handleRangeChange(opt.days)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                selectedDays === opt.days && !showCustom
                  ? "bg-blue-600 text-white"
                  : "bg-surface-card text-content-secondary hover:bg-surface-raised border border-edge"
              }`}
            >
              {opt.label}
            </button>
          ))}
          {dataLoading && (
            <div className="flex items-center gap-1.5 text-blue-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-xs font-medium">Laden...</span>
            </div>
          )}
          <div className="ml-auto">
            <DateRangePicker
              from={customFrom}
              to={customTo}
              onSelect={(f, t) => {
                if (f && t) {
                  setCustomFrom(f);
                  setCustomTo(t);
                  setShowCustom(true);
                  setSelectedDays("");
                  fetchData("", f, t);
                } else {
                  setCustomFrom("");
                  setCustomTo("");
                  setShowCustom(false);
                }
              }}
              theme={theme}
            />
          </div>
        </div>

        {/* Budget-Verwaltung */}
        <div className="bg-surface-card border border-edge rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-content-secondary flex items-center gap-2">
                <Euro className="w-4 h-4" /> Budget-Verwaltung
              </h2>
              <button
                onClick={() => setShowBudgetEditor(!showBudgetEditor)}
                className="text-xs text-blue-500 hover:text-blue-400 flex items-center gap-1 transition-colors"
              >
                {showBudgetEditor ? "Schliessen" : "Tagesbudgets bearbeiten"}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showBudgetEditor ? "rotate-180" : ""}`}
                />
              </button>
            </div>

            {/* Standard-Tagesbudget */}
            <div className="flex items-center gap-3">
              <label className="text-sm text-content-secondary whitespace-nowrap">
                Standard-Tagesbudget:
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={defaultBudget}
                  onChange={(e) => setDefaultBudget(e.target.value)}
                  onBlur={() => {
                    if (showCustom) fetchData("", customFrom, customTo);
                    else fetchData(selectedDays);
                  }}
                  className="w-24 px-3 py-2 bg-surface border border-edge rounded-lg text-sm text-content focus:outline-none focus:border-blue-500"
                  min="0"
                  step="50"
                />
                <span className="text-sm text-content-muted">€ / Tag</span>
              </div>
              <span className="text-xs text-content-muted">
                (wird für Tage ohne eigenes Budget verwendet)
              </span>
            </div>

            {/* Per-Day Budget Editor */}
            {showBudgetEditor && (
              <div className="border border-edge rounded-xl overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-surface-raised z-10">
                      <tr className="text-content-secondary text-xs uppercase tracking-wider">
                        <th className="text-left py-2 px-3">Datum</th>
                        <th className="text-left py-2 px-3">Tag</th>
                        <th className="text-right py-2 px-3">Budget (€)</th>
                        <th className="w-8 py-2 px-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {rangeDates.map((date) => {
                        const hasOverride = date in dailyBudgets;
                        const displayValue = hasOverride
                          ? dailyBudgets[date]
                          : defaultBudget;
                        const dt = new Date(
                          Number(date.slice(0, 4)),
                          Number(date.slice(5, 7)) - 1,
                          Number(date.slice(8, 10))
                        );
                        const weekday = dt.toLocaleDateString("de-DE", {
                          weekday: "short",
                        });
                        const formatted = dt.toLocaleDateString("de-DE", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        });
                        return (
                          <tr
                            key={date}
                            className={`border-t border-edge/50 ${hasOverride ? "bg-blue-500/5" : ""}`}
                          >
                            <td className="py-1.5 px-3 font-mono text-xs">
                              {formatted}
                            </td>
                            <td className="py-1.5 px-3 text-content-secondary text-xs">
                              {weekday}
                            </td>
                            <td className="py-1.5 px-3 text-right">
                              <input
                                type="number"
                                value={displayValue}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDailyBudgets((prev) => {
                                    const next = { ...prev };
                                    if (val === "") {
                                      delete next[date];
                                    } else {
                                      next[date] = val;
                                    }
                                    return next;
                                  });
                                }}
                                onBlur={() => {
                                  if (showCustom)
                                    fetchData("", customFrom, customTo);
                                  else fetchData(selectedDays);
                                }}
                                className={`w-20 px-2 py-1 border rounded text-sm text-content text-right focus:outline-none focus:border-blue-500 ${
                                  hasOverride
                                    ? "bg-blue-500/10 border-blue-500/30"
                                    : "bg-transparent border-edge"
                                }`}
                                min="0"
                                step="50"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              {hasOverride && (
                                <button
                                  onClick={() => {
                                    setDailyBudgets((prev) => {
                                      const next = { ...prev };
                                      delete next[date];
                                      return next;
                                    });
                                    setTimeout(() => {
                                      if (showCustom)
                                        fetchData("", customFrom, customTo);
                                      else fetchData(selectedDays);
                                    }, 50);
                                  }}
                                  className="text-content-muted hover:text-red-500 transition-colors text-base leading-none"
                                  title="Auf Standard zuruecksetzen"
                                >
                                  ×
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {Object.keys(dailyBudgets).length > 0 && (
                  <div className="border-t border-edge px-3 py-2 bg-surface-raised flex items-center justify-between">
                    <span className="text-xs text-content-muted">
                      {
                        Object.keys(dailyBudgets).filter((d) =>
                          rangeDates.includes(d)
                        ).length
                      }{" "}
                      Tage mit eigenem Budget
                    </span>
                    <button
                      onClick={() => {
                        setDailyBudgets({});
                        setTimeout(() => {
                          if (showCustom)
                            fetchData("", customFrom, customTo);
                          else fetchData(selectedDays);
                        }, 50);
                      }}
                      className="text-xs text-red-500 hover:text-red-400 transition-colors"
                    >
                      Alle zuruecksetzen
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

        {/* Fehler-Banner */}
        {hasErrors && (
          <div
            className={`rounded-xl p-4 flex items-start gap-3 ${
              theme === "dark"
                ? "bg-red-900/20 border border-red-800/50"
                : "bg-red-50 border border-red-200"
            }`}
          >
            <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
            <div
              className={`text-sm ${theme === "dark" ? "text-red-300" : "text-red-700"}`}
            >
              {Object.entries(errors)
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <p key={k}>
                    <span className="font-medium capitalize">{k}:</span> {v}
                  </p>
                ))}
            </div>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard
            icon={<Users className="w-5 h-5" />}
            label="Typeform Responses"
            value={fmt(kpi.totalResponses)}
            color="blue"
            theme={theme}
          />
          <KPICard
            icon={<CheckCircle2 className="w-5 h-5" />}
            label="Qualifiziert"
            value={fmt(kpi.qualifiedCount)}
            sub={`${fmtPct(kpi.qualRate)} Rate`}
            color="green"
            theme={theme}
          />
          <KPICard
            icon={<Phone className="w-5 h-5" />}
            label="Calls gebucht"
            value={fmt(kpi.totalCalls)}
            sub={`${fmtPct(kpi.callRate)} Conv.`}
            color="purple"
            theme={theme}
          />
          <KPICard
            icon={<Euro className="w-5 h-5" />}
            label="Ad Spend"
            value={fmtEur(kpi.totalSpend)}
            sub={kpi.spendIsEstimated ? "geschaetzt" : "Meta API"}
            color="amber"
            theme={theme}
          />
        </div>

        {/* Cost Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label="Cost / Response"
            value={fmtEur(kpi.costPerResponse)}
          />
          <MetricCard
            label="Cost / Qualifiziert"
            value={fmtEur(kpi.costPerQualified)}
          />
          <MetricCard
            label="Cost / Call"
            value={fmtEur(kpi.costPerCall)}
          />
        </div>

        {/* Sales Metrics (wenn Sales-Daten vorhanden) */}
        {salesAgg.reportCount > 0 && (
          <div className="bg-surface-card border border-edge rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-medium text-content-secondary flex items-center gap-2">
              <DollarSign className="w-4 h-4" /> Sales Performance
              <span className="text-xs text-content-muted ml-auto">
                {salesAgg.reportCount} Report{salesAgg.reportCount > 1 ? "s" : ""} im Zeitraum
              </span>
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-3 rounded-xl bg-surface-raised/50">
                <p className="text-xs text-content-muted mb-1">Total Closes</p>
                <p className="text-xl font-bold">{totalCloses}</p>
                <p className="text-xs text-content-muted mt-1">
                  {salesAgg.totalAttended} Attended · {fmtPct(salesAgg.avgCloseRate)} Close Rate
                </p>
              </div>
              <div className="p-3 rounded-xl bg-surface-raised/50">
                <p className="text-xs text-content-muted mb-1">Revenue</p>
                <p className="text-xl font-bold text-green-500">
                  ${salesAgg.totalRevenue.toLocaleString("en-US")}
                </p>
                <p className="text-xs text-content-muted mt-1">
                  Show-up Rate: {fmtPct(salesAgg.avgShowUpRate)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-surface-raised/50">
                <p className="text-xs text-content-muted mb-1">Cost / Close</p>
                <p className="text-xl font-bold">
                  {totalCloses > 0 ? fmtEur(costPerClose) : "–"}
                </p>
                <p className="text-xs text-content-muted mt-1">
                  Ad Spend / Closes
                </p>
              </div>
              <div className="p-3 rounded-xl bg-surface-raised/50">
                <p className="text-xs text-content-muted mb-1">ROAS</p>
                <p className={`text-xl font-bold ${roas >= 1 ? "text-green-500" : "text-red-500"}`}>
                  {kpi.totalSpend > 0 ? `${roas.toFixed(2)}x` : "–"}
                </p>
                <p className="text-xs text-content-muted mt-1">
                  Revenue / Ad Spend
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Chart + Funnel */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Performance Chart */}
          <div className="lg:col-span-2 bg-surface-card border border-edge rounded-2xl p-5">
            <h2 className="text-sm font-medium text-content-secondary mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Taegliche Performance
            </h2>
            {daily.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={daily}>
                  <defs>
                    <linearGradient
                      id="gradResponses"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#3b82f6"
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor="#3b82f6"
                        stopOpacity={0}
                      />
                    </linearGradient>
                    <linearGradient
                      id="gradQualified"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#22c55e"
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor="#22c55e"
                        stopOpacity={0}
                      />
                    </linearGradient>
                    <linearGradient
                      id="gradCalls"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#a855f7"
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor="#a855f7"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={chart.grid}
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v: string) => v.slice(5)}
                    stroke={chart.axis}
                    fontSize={11}
                  />
                  <YAxis stroke={chart.axis} fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chart.tooltipBg,
                      border: `1px solid ${chart.tooltipBorder}`,
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: chart.tooltipText,
                    }}
                    labelStyle={{ color: chart.tooltipText }}
                  />
                  <Area
                    type="monotone"
                    dataKey="responses"
                    name="Responses"
                    stroke="#3b82f6"
                    fill="url(#gradResponses)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="qualified"
                    name="Qualifiziert"
                    stroke="#22c55e"
                    fill="url(#gradQualified)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="calls"
                    name="Calls"
                    stroke="#a855f7"
                    fill="url(#gradCalls)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[280px] flex items-center justify-center text-content-muted text-sm">
                Keine Daten fuer diesen Zeitraum
              </div>
            )}
          </div>

          {/* Funnel */}
          <div className="bg-surface-card border border-edge rounded-2xl p-5">
            <h2 className="text-sm font-medium text-content-secondary mb-4">
              Funnel
            </h2>
            <div className="space-y-3">
              {(() => {
                const extendedFunnel = [...funnel];
                if (salesAgg.reportCount > 0) {
                  extendedFunnel.push(
                    { label: "Attended Calls", value: salesAgg.totalAttended },
                    { label: "Closes", value: salesAgg.totalCloses }
                  );
                }
                return extendedFunnel;
              })().map((step, i) => {
                const extFunnel = [...funnel];
                if (salesAgg.reportCount > 0) {
                  extFunnel.push(
                    { label: "Attended Calls", value: salesAgg.totalAttended },
                    { label: "Closes", value: salesAgg.totalCloses }
                  );
                }
                const maxVal = Math.max(...extFunnel.map((s) => s.value), 1);
                const pct = (step.value / maxVal) * 100;
                const colors = [
                  "bg-blue-500",
                  "bg-green-500",
                  "bg-purple-500",
                  "bg-orange-500",
                  "bg-red-500",
                ];
                return (
                  <div key={step.label}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-content-secondary">
                        {step.label}
                      </span>
                      <span className="font-medium">{fmt(step.value)}</span>
                    </div>
                    <div className="h-8 bg-surface-raised rounded-lg overflow-hidden">
                      <div
                        className={`h-full ${colors[i]} rounded-lg transition-all duration-500`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {i < funnel.length - 1 && funnel[i].value > 0 && (
                      <p className="text-xs text-content-muted mt-1">
                        {"→"}{" "}
                        {(
                          (funnel[i + 1].value / funnel[i].value) *
                          100
                        ).toFixed(1)}
                        % Conversion
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Funnel-Hinweis */}
            <div className="mt-4 p-3 bg-surface-raised/50 rounded-lg">
              <p className="text-xs text-content-secondary">
                Typeform und Calendly sind unabhaengige Datenquellen. Calls
                koennen &gt; Qualifiziert sein, da manche direkt buchen.
              </p>
            </div>
          </div>
        </div>

        {/* Upcoming Calls + Meta Ads */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upcoming Calls */}
          <div className="bg-surface-card border border-edge rounded-2xl p-5">
            <h2 className="text-sm font-medium text-content-secondary mb-4 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Naechste Calls
              {upcoming.total > 0 && (
                <span className="ml-auto bg-blue-600/20 text-blue-500 text-xs font-medium px-2 py-0.5 rounded-full">
                  {upcoming.total}
                </span>
              )}
            </h2>
            {!upcomingData && !data.upcoming ? (
              <div className="flex items-center gap-2 text-content-muted text-sm">
                <Loader2 className="w-4 h-4 animate-spin" />
                Laden...
              </div>
            ) : upcoming.error ? (
              <p className="text-red-500 text-sm">{upcoming.error}</p>
            ) : upcoming.groups.length === 0 ? (
              <p className="text-content-muted text-sm">
                Keine anstehenden Calls
              </p>
            ) : (
              <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
                {upcoming.groups.map((group) => (
                  <div key={group.date}>
                    <p className="text-xs font-medium text-content-secondary uppercase tracking-wider mb-2">
                      {group.label}
                    </p>
                    <div className="space-y-2">
                      {group.events.map((evt, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-3 p-2 rounded-lg hover:bg-surface-raised/50"
                        >
                          <span className="text-sm font-mono text-blue-500 w-12">
                            {evt.time}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm truncate">{evt.name}</p>
                            {evt.email && (
                              <p className="text-xs text-content-muted truncate">
                                {evt.email}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Meta Ads Table */}
          <div className="bg-surface-card border border-edge rounded-2xl p-5">
            <h2 className="text-sm font-medium text-content-secondary mb-4 flex items-center gap-2">
              <BarChart3 className="w-4 h-4" />
              Meta Ads Performance
              {!data.metaConnected && (
                <span className="ml-auto text-xs text-content-muted">
                  nicht verbunden
                </span>
              )}
            </h2>
            {metaAds.error ? (
              <p className="text-red-500 text-sm">{metaAds.error}</p>
            ) : metaAds.rows.length === 0 ? (
              <div className="text-center py-8">
                <BarChart3 className="w-8 h-8 text-content-dim mx-auto mb-2" />
                <p className="text-content-muted text-sm">
                  {data.metaConnected
                    ? "Keine Anzeigen in diesem Zeitraum"
                    : "Meta Ads API nicht verbunden"}
                </p>
                {!data.metaConnected && (
                  <p className="text-content-dim text-xs mt-1">
                    META_ACCESS_TOKEN und META_AD_ACCOUNT_ID in .env setzen
                  </p>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-content-secondary text-xs uppercase tracking-wider border-b border-edge">
                      <th className="text-left pb-2 pr-3">Anzeige</th>
                      <th className="text-right pb-2 px-2">Spend</th>
                      <th className="text-right pb-2 px-2">Klicks</th>
                      <th className="text-right pb-2 px-2">CTR</th>
                      <th className="text-right pb-2 pl-2">CPL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metaAds.rows.slice(0, 15).map((ad) => (
                      <tr
                        key={ad.ad_id}
                        className="border-b border-edge/50 hover:bg-surface-raised/30"
                      >
                        <td className="py-2 pr-3">
                          <p className="truncate max-w-[180px]">
                            {ad.ad_name}
                          </p>
                          <p className="text-xs text-content-muted truncate max-w-[180px]">
                            {ad.campaign_name}
                          </p>
                        </td>
                        <td className="text-right px-2 font-mono text-xs">
                          {fmtEur(ad.spend)}
                        </td>
                        <td className="text-right px-2 font-mono text-xs">
                          {fmt(ad.clicks)}
                        </td>
                        <td className="text-right px-2 font-mono text-xs">
                          {ad.ctr.toFixed(2)}%
                        </td>
                        <td className="text-right pl-2 font-mono text-xs">
                          {ad.cost_per_conversion !== null
                            ? fmtEur(ad.cost_per_conversion)
                            : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Ad Performance Baum */}
        {data.adPerformance && data.adPerformance.length > 0 && (
          <AdPerformanceTree data={data.adPerformance} />
        )}

        {/* Spend Chart (wenn Meta verbunden) */}
        {daily.some((d) => d.spend > 0) && (
          <div className="bg-surface-card border border-edge rounded-2xl p-5">
            <h2 className="text-sm font-medium text-content-secondary mb-4 flex items-center gap-2">
              <Euro className="w-4 h-4" /> Taegliches Budget
            </h2>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={daily.filter((d) => d.spend > 0)}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chart.grid}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v: string) => v.slice(5)}
                  stroke={chart.axis}
                  fontSize={11}
                />
                <YAxis stroke={chart.axis} fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chart.tooltipBg,
                    border: `1px solid ${chart.tooltipBorder}`,
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: chart.tooltipText,
                  }}
                  labelStyle={{ color: chart.tooltipText }}
                  formatter={(v) => fmtEur(Number(v ?? 0))}
                />
                <Bar dataKey="spend" name="Spend" radius={[4, 4, 0, 0]}>
                  {daily
                    .filter((d) => d.spend > 0)
                    .map((_, i) => (
                      <Cell key={i} fill="#f59e0b" fillOpacity={0.7} />
                    ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        </>)}

        {/* ── Sales Tab ──────────────────────────────── */}
        {activeTab === "sales" && (<>
          {/* Sales Input */}
          <div className="bg-surface-card border border-edge rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-medium text-content-secondary flex items-center gap-2">
              <ClipboardPaste className="w-4 h-4" /> Daily Sales Report einfuegen
            </h2>
            <textarea
              value={salesInput}
              onChange={(e) => {
                setSalesInput(e.target.value);
                setSalesError(null);
                setSalesSuccess(null);
                setSalesPreview(null);
              }}
              placeholder={"DAILY SALES REPORT | December 13, 2026\n\nCALL PERFORMANCE\nScheduled Calls: 16\nAttended Calls: 11\n..."}
              rows={12}
              className="w-full px-4 py-3 bg-surface border border-edge rounded-xl text-sm text-content font-mono placeholder-content-muted focus:outline-none focus:border-blue-500 resize-y"
            />
            <div className="flex items-center gap-3">
              <button
                onClick={handleParseSales}
                disabled={!salesInput.trim()}
                className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Report parsen
              </button>
              {salesError && (
                <p className="text-red-500 text-sm">{salesError}</p>
              )}
              {salesSuccess && (
                <p className="text-green-500 text-sm">{salesSuccess}</p>
              )}
            </div>
          </div>

          {/* Parsed Preview */}
          {salesPreview && (
            <div className="bg-surface-card border border-green-500/30 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-green-500 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Geparster Report – {salesPreview.date}
                </h2>
                <button
                  onClick={handleSaveSales}
                  disabled={salesDbLoading}
                  className="px-5 py-2 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition-colors disabled:opacity-60 flex items-center gap-2"
                >
                  {salesDbLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Speichern
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="p-3 bg-surface-raised/50 rounded-xl space-y-2">
                  <p className="text-xs text-content-muted font-medium uppercase tracking-wider">Call Performance</p>
                  <div className="space-y-1">
                    <div className="flex justify-between"><span className="text-content-secondary">Scheduled</span><span className="font-mono">{salesPreview.callPerformance.scheduledCalls}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Attended</span><span className="font-mono">{salesPreview.callPerformance.attendedCalls}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">No-Shows</span><span className="font-mono">{salesPreview.callPerformance.noShows}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Canceled/Rescheduled</span><span className="font-mono">{salesPreview.callPerformance.canceledRescheduled}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Show-up Rate</span><span className="font-mono">{salesPreview.callPerformance.showUpRate}%</span></div>
                  </div>
                </div>
                <div className="p-3 bg-surface-raised/50 rounded-xl space-y-2">
                  <p className="text-xs text-content-muted font-medium uppercase tracking-wider">Sales Performance</p>
                  <div className="space-y-1">
                    <div className="flex justify-between"><span className="text-content-secondary">Same-Day Closes</span><span className="font-mono">{salesPreview.salesPerformance.sameDayCloses}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Follow-up Closes</span><span className="font-mono">{salesPreview.salesPerformance.followUpCloses}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Close Rate</span><span className="font-mono">{salesPreview.salesPerformance.sameDayCloseRate}%</span></div>
                  </div>
                </div>
                <div className="p-3 bg-surface-raised/50 rounded-xl space-y-2">
                  <p className="text-xs text-content-muted font-medium uppercase tracking-wider">Revenue</p>
                  <div className="space-y-1">
                    <div className="flex justify-between"><span className="text-content-secondary">Total Revenue</span><span className="font-mono font-bold text-green-500">${salesPreview.totalRevenue.toLocaleString("en-US")}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Platinum</span><span className="font-mono">{salesPreview.breakdown.platinum.count}x – ${salesPreview.breakdown.platinum.revenue.toLocaleString("en-US")}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Gold (New)</span><span className="font-mono">{salesPreview.breakdown.goldNew.count}x – ${salesPreview.breakdown.goldNew.revenue.toLocaleString("en-US")}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Gold (Upgrade)</span><span className="font-mono">{salesPreview.breakdown.goldUpgrade.count}x – ${salesPreview.breakdown.goldUpgrade.revenue.toLocaleString("en-US")}</span></div>
                    <div className="flex justify-between"><span className="text-content-secondary">Renewals</span><span className="font-mono">{salesPreview.breakdown.renewals.count}x – ${salesPreview.breakdown.renewals.revenue.toLocaleString("en-US")}</span></div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Saved Reports History */}
          <div className="bg-surface-card border border-edge rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-medium text-content-secondary flex items-center gap-2">
              <Calendar className="w-4 h-4" /> Gespeicherte Reports
              {salesReports.length > 0 && (
                <span className="ml-auto text-xs text-content-muted">
                  {salesReports.length} Report{salesReports.length > 1 ? "s" : ""}
                </span>
              )}
            </h2>
            {salesDbLoading && salesReports.length === 0 ? (
              <div className="text-center py-4">
                <Loader2 className="w-5 h-5 animate-spin text-blue-500 mx-auto mb-2" />
                <p className="text-content-muted text-sm">Lade Reports...</p>
              </div>
            ) : salesReports.length === 0 ? (
              <p className="text-content-muted text-sm py-4 text-center">
                Noch keine Sales Reports gespeichert. Fuege oben Logans Daily Report ein.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-content-muted border-b border-edge uppercase tracking-wider">
                      <th className="text-left pb-2 pr-2">Datum</th>
                      <th className="text-right pb-2 px-2">Scheduled</th>
                      <th className="text-right pb-2 px-2">Attended</th>
                      <th className="text-right pb-2 px-2">Show-up</th>
                      <th className="text-right pb-2 px-2">Closes</th>
                      <th className="text-right pb-2 px-2">Close Rate</th>
                      <th className="text-right pb-2 px-2">Revenue</th>
                      <th className="text-right pb-2 pl-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesReports.map((report) => {
                      const closes = report.salesPerformance.sameDayCloses + report.salesPerformance.followUpCloses;
                      const closeRate = report.callPerformance.attendedCalls > 0
                        ? ((closes / report.callPerformance.attendedCalls) * 100).toFixed(1)
                        : "0.0";
                      return (
                        <tr key={report.date} className="border-b border-edge/50 hover:bg-surface-raised/30">
                          <td className="py-2 pr-2 font-medium">{report.date}</td>
                          <td className="text-right px-2 font-mono">{report.callPerformance.scheduledCalls}</td>
                          <td className="text-right px-2 font-mono">{report.callPerformance.attendedCalls}</td>
                          <td className="text-right px-2 font-mono">{report.callPerformance.showUpRate}%</td>
                          <td className="text-right px-2 font-mono font-semibold">{closes}</td>
                          <td className="text-right px-2 font-mono">{closeRate}%</td>
                          <td className="text-right px-2 font-mono font-semibold text-green-500">${report.totalRevenue.toLocaleString("en-US")}</td>
                          <td className="text-right pl-2">
                            <button
                              onClick={() => handleDeleteSalesReport(report.date)}
                              className="p-1 text-content-muted hover:text-red-500 transition-colors"
                              title="Report loeschen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {salesReports.length > 1 && (
                    <tfoot>
                      <tr className="border-t border-edge font-semibold">
                        <td className="py-2 pr-2">Gesamt</td>
                        <td className="text-right px-2 font-mono">{salesAgg.totalScheduled}</td>
                        <td className="text-right px-2 font-mono">{salesAgg.totalAttended}</td>
                        <td className="text-right px-2 font-mono">{fmtPct(salesAgg.avgShowUpRate)}</td>
                        <td className="text-right px-2 font-mono">{salesAgg.totalCloses}</td>
                        <td className="text-right px-2 font-mono">{fmtPct(salesAgg.avgCloseRate)}</td>
                        <td className="text-right px-2 font-mono text-green-500">${salesAgg.totalRevenue.toLocaleString("en-US")}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>
        </>)}

        {/* Footer */}
        <footer className="text-center text-xs text-content-dim py-4">
          DSU Platinum Analytics · Auto-Refresh alle 5 Min ·{" "}
          {data.range.since} bis {data.range.until}
        </footer>
      </main>
    </div>
  );
}


/* ── Ad Performance Tree ────────────────────────────── */

type AdNode = { id: string; name: string; responses: number; qualified: number; calls: number };
type AdSetNode = AdNode & { ads: AdNode[] };
type CampaignNode = AdNode & { adSets: AdSetNode[] };

function AdPerformanceTree({ data }: { data: CampaignNode[] }) {
  const [expandedCampaigns, setExpandedCampaigns] = useState<Set<string>>(new Set());
  const [expandedAdSets, setExpandedAdSets] = useState<Set<string>>(new Set());

  const toggleCampaign = (id: string) => {
    setExpandedCampaigns((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAdSet = (campaignId: string, adSetId: string) => {
    const key = `${campaignId}::${adSetId}`;
    setExpandedAdSets((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const callRate = (calls: number, responses: number) =>
    responses > 0 ? `${((calls / responses) * 100).toFixed(1)} %` : "–";

  const displayName = (id: string, name: string) =>
    id === "unbekannt" ? "Ohne UTM-Zuordnung" : name || id;

  return (
    <div className="bg-surface-card border border-edge rounded-2xl p-5">
      <h2 className="text-sm font-medium text-content-secondary mb-4 flex items-center gap-2">
        <BarChart3 className="w-4 h-4" /> Ad-Set Performance
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-content-muted border-b border-edge">
              <th className="text-left pb-2 pr-2 font-medium">Name</th>
              <th className="text-right pb-2 px-2 font-medium w-24">Responses</th>
              <th className="text-right pb-2 px-2 font-medium w-24">Qualifiziert</th>
              <th className="text-right pb-2 px-2 font-medium w-20">Calls</th>
              <th className="text-right pb-2 pl-2 font-medium w-24">Call-Rate</th>
            </tr>
          </thead>
          <tbody>
            {data.map((campaign) => {
              const cExpanded = expandedCampaigns.has(campaign.id);
              return (
                <React.Fragment key={campaign.id}>
                  {/* Campaign Row */}
                  <tr
                    className="border-b border-edge/50 hover:bg-surface-card/80 cursor-pointer"
                    onClick={() => toggleCampaign(campaign.id)}
                  >
                    <td className="py-2 pr-2 font-semibold flex items-center gap-1">
                      {cExpanded ? (
                        <ChevronDown className="w-4 h-4 text-content-muted flex-shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-content-muted flex-shrink-0" />
                      )}
                      <span className="truncate">{displayName(campaign.id, campaign.name)}</span>
                    </td>
                    <td className="text-right px-2 font-mono font-semibold">{campaign.responses}</td>
                    <td className="text-right px-2 font-mono font-semibold">{campaign.qualified}</td>
                    <td className="text-right px-2 font-mono font-semibold">{campaign.calls}</td>
                    <td className="text-right pl-2 font-mono font-semibold">{callRate(campaign.calls, campaign.responses)}</td>
                  </tr>

                  {/* Ad Sets */}
                  {cExpanded &&
                    campaign.adSets.map((adSet) => {
                      const asKey = `${campaign.id}::${adSet.id}`;
                      const asExpanded = expandedAdSets.has(asKey);
                      return (
                        <React.Fragment key={asKey}>
                          <tr
                            className="border-b border-edge/30 hover:bg-surface-card/80 cursor-pointer"
                            onClick={() => toggleAdSet(campaign.id, adSet.id)}
                          >
                            <td className="py-1.5 pr-2 flex items-center gap-1 pl-6">
                              {asExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-content-muted flex-shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-content-muted flex-shrink-0" />
                              )}
                              <span className="truncate text-content-secondary">
                                {displayName(adSet.id, adSet.name)}
                              </span>
                            </td>
                            <td className="text-right px-2 font-mono text-content-secondary">{adSet.responses}</td>
                            <td className="text-right px-2 font-mono text-content-secondary">{adSet.qualified}</td>
                            <td className="text-right px-2 font-mono text-content-secondary">{adSet.calls}</td>
                            <td className="text-right pl-2 font-mono text-content-secondary">{callRate(adSet.calls, adSet.responses)}</td>
                          </tr>

                          {/* Ads */}
                          {asExpanded &&
                            adSet.ads.map((ad) => (
                              <tr
                                key={`${asKey}::${ad.id}`}
                                className="border-b border-edge/20 hover:bg-surface-card/80"
                              >
                                <td className="py-1 pr-2 pl-12 truncate text-content-muted text-xs">
                                  {displayName(ad.id, ad.name)}
                                </td>
                                <td className="text-right px-2 font-mono text-xs text-content-muted">{ad.responses}</td>
                                <td className="text-right px-2 font-mono text-xs text-content-muted">{ad.qualified}</td>
                                <td className="text-right px-2 font-mono text-xs text-content-muted">{ad.calls}</td>
                                <td className="text-right pl-2 font-mono text-xs text-content-muted">{callRate(ad.calls, ad.responses)}</td>
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Sub-Components ─────────────────────────────────── */

function KPICard({
  icon,
  label,
  value,
  sub,
  color,
  theme,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  color: "blue" | "green" | "purple" | "amber";
  theme: "dark" | "light";
}) {
  const dark = {
    blue: "bg-blue-600/15 text-blue-400",
    green: "bg-green-600/15 text-green-400",
    purple: "bg-purple-600/15 text-purple-400",
    amber: "bg-amber-600/15 text-amber-400",
  };
  const light = {
    blue: "bg-blue-100 text-blue-600",
    green: "bg-green-100 text-green-600",
    purple: "bg-purple-100 text-purple-600",
    amber: "bg-amber-100 text-amber-600",
  };
  const colors = theme === "dark" ? dark[color] : light[color];

  return (
    <div className="bg-surface-card border border-edge rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center ${colors}`}
        >
          {icon}
        </div>
        <span className="text-xs text-content-secondary">{label}</span>
      </div>
      <p className="text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs text-content-muted mt-1">{sub}</p>}
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface-card border border-edge rounded-xl p-4 flex items-center justify-between">
      <span className="text-sm text-content-secondary">{label}</span>
      <span className="text-lg font-semibold">{value}</span>
    </div>
  );
}
