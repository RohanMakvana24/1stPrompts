"use client";
// Adapted from Corbel by Code and Chill (21st.dev/@codeandchill/components/corbel-sales-dashboard)
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  useMotionValueEvent,
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import {
  ArrowUp,
  ArrowRight,
  Check,
  Clock,
  Download,
  Info,
  ShoppingCart,
  type LucideIcon,
} from "lucide-react";
const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
/* calm: no overshoot anywhere */
const BACK: [number, number, number, number] = [0.22, 1, 0.36, 1];

/* ── formatters ─────────────────────────────────────────────────────────── */
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const money2 = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const moneyK = (n: number) => `$${(n / 1000).toFixed(1)}k`;
const num = (n: number) => Math.round(n).toLocaleString("en-US");
const pct = (n: number, d = 0) => `${(n * 100).toFixed(d)}%`;
type Scope = "all" | "online" | "store";
const SCOPES: { id: Scope; label: string }[] = [
  { id: "all", label: "Overview" },
  { id: "online", label: "Online" },
  { id: "store", label: "In store" },
];
const YEAR = 2026;
const MONTH = 9;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const REV: Record<"online" | "store", Record<"cur" | "prev", number[]>> = {
  online: {
    cur: [
      11.2, 13.4, 16.8, 14.1, 18.9, 25.4, 21.7, 19.6, 23.8, 26.1, 27.5, 31.2,
    ],
    prev: [
      8.4, 9.9, 12.1, 11.6, 14.2, 18.8, 16.4, 15.1, 17.9, 18.6, 21.3, 26.8,
    ],
  },
  store: {
    cur: [7.6, 8.1, 9.4, 9.9, 10.2, 13.1, 12.6, 11.8, 12.9, 13.4, 14.8, 18.6],
    prev: [6.9, 7.2, 8.8, 8.1, 9.6, 11.4, 10.9, 10.3, 11.2, 11.9, 13.6, 17.4],
  },
};
function revenue(scope: Scope, year: "cur" | "prev"): number[] {
  if (scope !== "all") return REV[scope][year].slice();
  return REV.online[year].map(
    (v, i) => +(v + (REV.store[year][i] ?? 0)).toFixed(1),
  );
}
function axisMax(s: Scope) {
  const top = Math.max(...revenue(s, "cur"), ...revenue(s, "prev")) * 1.04;
  const step = [5, 10, 15, 20, 25, 30].find((st) => st * 4 >= top) ?? 30;
  return step * 4;
}
const AOV: Record<Scope, number> = { all: 71, online: 64, store: 86 };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAYPARTS = [
  "12 AM – 8 AM",
  "8 AM – 12 PM",
  "12 PM – 4 PM",
  "4 PM – 12 AM",
];
const DAYPART_SHORT = ["12–8a", "8a–12p", "12–4p", "4p–12a"];
const HEAT: Record<"online" | "store", number[][]> = {
  online: [
    [1800, 1650, 1720, 1900, 2100, 2600, 2400],
    [5200, 4800, 5600, 5100, 4700, 6900, 7400],
    [6100, 5900, 6400, 7200, 6600, 8800, 9100],
    [8900, 8200, 9600, 9100, 7700, 6400, 8300],
  ],
  store: [
    [0, 0, 0, 0, 0, 0, 0],
    [620, 540, 600, 680, 820, 1900, 1500],
    [980, 910, 1040, 1150, 1380, 2600, 2200],
    [740, 690, 810, 880, 1240, 1500, 900],
  ],
};
const heat = (s: Scope) =>
  s !== "all"
    ? HEAT[s]
    : HEAT.online.map((r, i) => r.map((v, j) => v + (HEAT.store[i]?.[j] ?? 0)));
interface Split {
  label: string;
  value: number;
}
function visitSplit(s: Scope): {
  total: number;
  delta: number;
  label: string;
  parts: Split[];
} {
  if (s === "store")
    return {
      total: 52460,
      delta: 0.031,
      label: "Store footfall",
      parts: [
        { label: "Walk-in", value: 37250 },
        { label: "Click & collect", value: 11020 },
        { label: "Appointments", value: 4190 },
      ],
    };
  if (s === "online")
    return {
      total: 162400,
      delta: 0.112,
      label: "Website visits",
      parts: [
        { label: "Mobile", value: 103940 },
        { label: "Desktop", value: 47100 },
        { label: "Tablet", value: 11360 },
      ],
    };
  return {
    total: 214860,
    delta: 0.085,
    label: "Total visits",
    parts: [
      { label: "Website", value: 162400 },
      { label: "In store", value: 41440 },
      { label: "Click & collect", value: 11020 },
    ],
  };
}
const KPI: Record<
  Scope,
  {
    active: number;
    activeD: number;
    units: number;
    unitsD: number;
    conv: number;
    convD: number;
    score: number;
    scoreD: number;
    note: [string, string];
  }
> = {
  all: {
    active: 48320,
    activeD: 0.142,
    units: 3842,
    unitsD: 0.064,
    conv: 0.048,
    convD: -0.002,
    score: 86,
    scoreD: 3,
    note: [
      "Ahead of plan",
      "Both channels beat last month. Online did most of the lifting.",
    ],
  },
  online: {
    active: 31140,
    activeD: 0.186,
    units: 2316,
    unitsD: 0.098,
    conv: 0.039,
    convD: -0.004,
    score: 91,
    scoreD: 6,
    note: [
      "Online is carrying the quarter",
      "Mobile checkout is converting better since the new payment page.",
    ],
  },
  store: {
    active: 17180,
    activeD: 0.071,
    units: 1526,
    unitsD: 0.022,
    conv: 0.074,
    convD: 0.008,
    score: 74,
    scoreD: -2,
    note: [
      "Shops slightly behind plan",
      "Weekday footfall dipped at Harbor. Weekends are still strong.",
    ],
  },
};
const UNIT_TARGET: Record<Scope, number> = {
  all: 5000,
  online: 3000,
  store: 2000,
};
const EQ: Record<Scope, number[]> = {
  all: [0.42, 0.55, 0.5, 0.68, 0.61, 0.74, 0.58, 0.82, 0.7, 0.9],
  online: [0.35, 0.48, 0.44, 0.6, 0.56, 0.66, 0.5, 0.7, 0.62, 0.78],
  store: [0.6, 0.72, 0.66, 0.8, 0.7, 0.88, 0.76, 0.9, 0.84, 1],
};
const fillY = (v: number, max: number) => (1 - Math.min(1, v / max)) * 100;

/* ── orders ─────────────────────────────────────────────────────────────── */
type Channel = "online" | "store";
type OrderStatus = "pending" | "paid" | "packed" | "shipped" | "delivered";
const FLOW: OrderStatus[] = [
  "pending",
  "paid",
  "packed",
  "shipped",
  "delivered",
];
const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
};
const STAFF = ["Leo Tanaka", "Jonah Okafor"];
interface Line {
  name: string;
  qty: number;
  price: number;
  hue: number;
}
interface OrderEvent {
  status: OrderStatus;
  ago: number;
  by: string;
}
interface Order {
  id: string;
  customer: string;
  city: string;
  hue: number;
  channel: Channel;
  payment: string;
  status: OrderStatus;
  placed: number;
  lines: Line[];
  address: string;
  history: OrderEvent[];
}
const PRODUCTS: Record<string, [number, number]> = {
  "Stoneware Mug, Fog": [24, 210],
  "Linen Tea Towels, set of 3": [32, 30],
  "Oak Serving Board": [58, 35],
  "Copper Watering Can": [74, 20],
  "Ceramic Planter, Sand": [38, 40],
  "Waffle Bath Towel": [42, 190],
  "Brass Desk Lamp": [129, 45],
  "Walnut Pen Tray": [36, 25],
  "Glass Carafe, 1 L": [28, 195],
  "Wool Throw, Moss": [118, 110],
  "Beeswax Candles, pair": [22, 48],
  "Cast Iron Skillet": [64, 230],
  "Pour-over Kettle": [89, 200],
};
const L = (name: string, qty: number): Line => ({
  name,
  qty,
  price: PRODUCTS[name]?.[0] ?? 0,
  hue: PRODUCTS[name]?.[1] ?? 200,
});
function seedOrder(
  id: string,
  customer: string,
  city: string,
  hue: number,
  placed: number,
  channel: Channel,
  payment: string,
  status: OrderStatus,
  lines: Line[],
  street: string,
): Order {
  const reach = FLOW.indexOf(status);
  const history: OrderEvent[] = FLOW.slice(0, reach + 1).map((s, i) => ({
    status: s,
    ago: Math.max(2, placed - i * (placed / (reach + 1.4))),
    by:
      i === 0
        ? "Checkout"
        : i === 1
          ? "Payment"
          : (STAFF[(id.charCodeAt(id.length - 1) + i) % 2] ?? "Leo Tanaka"),
  }));
  return {
    id,
    customer,
    city,
    hue,
    channel,
    payment,
    status,
    placed,
    lines,
    history,
    address: channel === "store" ? "Collected in store" : `${street}, ${city}`,
  };
}
const SEED_ORDERS: Order[] = [
  seedOrder(
    "#10482",
    "Sofia Bianchi",
    "Brooklyn, NY",
    181,
    22,
    "online",
    "Apple Pay",
    "pending",
    [L("Oak Serving Board", 1), L("Beeswax Candles, pair", 2)],
    "412 Willow St",
  ),
  seedOrder(
    "#10481",
    "Ravi Kapoor",
    "Phoenix, AZ",
    60,
    100,
    "online",
    "Card",
    "pending",
    [L("Stoneware Mug, Fog", 2)],
    "88 Cedar St",
  ),
  seedOrder(
    "#10480",
    "Hana Sato",
    "San Diego, CA",
    350,
    190,
    "online",
    "PayPal",
    "pending",
    [L("Wool Throw, Moss", 1)],
    "731 Maple St",
  ),
  seedOrder(
    "#10479",
    "Amara Okoye",
    "Austin, TX",
    25,
    300,
    "store",
    "Card",
    "paid",
    [L("Brass Desk Lamp", 1), L("Walnut Pen Tray", 1)],
    "",
  ),
  seedOrder(
    "#10478",
    "Wren & Field Café",
    "Denver, CO",
    150,
    420,
    "online",
    "Card",
    "packed",
    [L("Stoneware Mug, Fog", 24), L("Glass Carafe, 1 L", 12)],
    "19 Birch St",
  ),
  seedOrder(
    "#10477",
    "Theo Lindqvist",
    "Seattle, WA",
    200,
    560,
    "online",
    "Apple Pay",
    "paid",
    [L("Pour-over Kettle", 1)],
    "506 Alder St",
  ),
  seedOrder(
    "#10476",
    "Marcus Hale",
    "Chicago, IL",
    215,
    700,
    "store",
    "Cash",
    "delivered",
    [L("Cast Iron Skillet", 1), L("Linen Tea Towels, set of 3", 1)],
    "",
  ),
  seedOrder(
    "#10475",
    "Elena Marsh",
    "Portland, OR",
    330,
    900,
    "online",
    "Card",
    "shipped",
    [L("Wool Throw, Moss", 1), L("Beeswax Candles, pair", 1)],
    "240 Willow St",
  ),
  seedOrder(
    "#10474",
    "The Linen Room",
    "Charleston, SC",
    209,
    1150,
    "online",
    "Card",
    "shipped",
    [L("Waffle Bath Towel", 18)],
    "77 Maple St",
  ),
  seedOrder(
    "#10473",
    "Oliver Grant",
    "Boston, MA",
    45,
    1500,
    "store",
    "Card",
    "delivered",
    [L("Ceramic Planter, Sand", 2)],
    "",
  ),
  seedOrder(
    "#10472",
    "Kofi Mensah",
    "Atlanta, GA",
    170,
    1900,
    "online",
    "PayPal",
    "delivered",
    [L("Copper Watering Can", 1)],
    "903 Cedar St",
  ),
  seedOrder(
    "#10471",
    "Greta Novak",
    "Minneapolis, MN",
    209,
    2400,
    "store",
    "Apple Pay",
    "delivered",
    [L("Glass Carafe, 1 L", 1), L("Stoneware Mug, Fog", 2)],
    "",
  ),
  seedOrder(
    "#10470",
    "Ines Duarte",
    "Miami, FL",
    10,
    2900,
    "online",
    "Card",
    "packed",
    [L("Linen Tea Towels, set of 3", 1), L("Beeswax Candles, pair", 1)],
    "15 Alder St",
  ),
  seedOrder(
    "#10469",
    "Clara Jensen",
    "Madison, WI",
    190,
    3500,
    "store",
    "Card",
    "delivered",
    [L("Walnut Pen Tray", 1)],
    "",
  ),
];
const subtotal = (o: Order) => o.lines.reduce((s, l) => s + l.qty * l.price, 0);
const shippingOf = (o: Order) =>
  o.channel === "store" || subtotal(o) > 75 ? 0 : 6.5;
const orderTotal = (o: Order) => subtotal(o) + shippingOf(o);
function Count({
  value,
  format,
  duration = 1.2,
  delay = 0,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] });
    return () => c.stop();
  }, [value, duration, delay, reduce, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

function Delta({ v, points = false }: { v: number; points?: boolean }) {
  const down = v < 0;
  const txt = points
    ? `${Math.abs(v * 100).toFixed(1)} pt`
    : `${Math.abs(v * 100).toFixed(1)}%`;
  return (
    <span className={`cb-delta ${down ? "is-down" : ""}`}>
      <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />
      <span className="sr-only">{down ? "down " : "up "}</span>
      {txt}
    </span>
  );
}

function InfoDot({ text }: { text: string }) {
  return (
    <span
      className="cb-faint inline-grid place-items-center rounded-full"
      tabIndex={0}
      role="note"
      aria-label={text}
      title={text}
    >
      <Info size={14} aria-hidden="true" />
    </span>
  );
}

/** Equal-column segmented control: the pill only ever moves on x. */
function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  tabs = false,
  counts,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  small?: boolean;
  tabs?: boolean;
  counts?: Partial<Record<T, number>>;
}) {
  const i = Math.max(
    0,
    items.findIndex((x) => x.id === value),
  );
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n =
      (i + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length;
    const next = items[n];
    if (!next) return;
    onChange(next.id);
    const btn = e.currentTarget.querySelectorAll("button")[n];
    btn?.focus();
  };
  return (
    <div
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      onKeyDown={onKey}
      className="cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]"
    >
      <span
        className="pointer-events-none absolute inset-y-[3px] left-[3px]"
        style={{ width: `calc((100% - 6px) / ${items.length})` }}
        aria-hidden="true"
      >
        <motion.span
          className="block h-full rounded-full bg-[var(--cb-glass-3)] shadow-[0_2px_8px_rgba(20,40,56,.1)] [.cb[data-theme=dark]_&]:bg-white/15"
          initial={false}
          animate={{ x: `${i * 100}%` }}
          transition={{ duration: 0.5, ease: EXPO }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value;
        const n = counts?.[it.id];
        return (
          <button
            key={it.id}
            type="button"
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? on : undefined}
            aria-pressed={tabs ? undefined : on}
            tabIndex={tabs && !on ? -1 : 0}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors ${small ? "h-7 px-[11px] text-xs" : "h-8 px-3.5 text-[12.5px]"} ${on ? "" : "cb-muted hover:text-[var(--cb-text)]"}`}
          >
            {it.label}
            {n !== undefined && (
              <span
                className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px] transition-colors ${on ? "bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]" : "cb-well cb-faint"}`}
              >
                {n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
/** A card landing in reading order: up, a touch of scale, settle. */
function Land({
  i = 0,
  className = "",
  children,
  as = "section",
  label,
}: {
  i?: number;
  className?: string;
  children: ReactNode;
  as?: "section" | "div";
  label?: string;
}) {
  const Comp = as === "section" ? motion.section : motion.div;
  return (
    <Comp
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 26, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.9, ease: EXPO, delay: 0.05 + i * 0.07 }}
    >
      {children}
    </Comp>
  );
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/* =========================================================================
   Dashboard
   ========================================================================= */
function KpiTile({
  i,
  tone,
  label,
  tip,
  value,
  format,
  delta,
  points,
  more,
  onMore,
  children,
}: {
  i: number;
  tone: "sky" | "mint" | "lemon" | "coral";
  label: string;
  tip: string;
  value: number;
  format: (n: number) => string;
  delta: number;
  points?: boolean;
  more: string;
  onMore: () => void;
  children: ReactNode;
}) {
  return (
    <motion.article
      className={`cb-tile cb-${tone} grid min-w-0 gap-3 px-5 pb-4 pt-[18px] max-sm:gap-2 max-sm:p-3.5`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.6,
        ease: [0.22, 1, 0.36, 1],
        delay: 0.27 + i * 0.08,
      }}
      whileHover={{
        y: -3,
        transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
      }}
    >
      <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
        {label} <InfoDot text={tip} />
      </h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="whitespace-nowrap text-[26px] font-semibold leading-[1.1] tracking-[-0.025em] max-sm:text-[22px]">
            <Count value={value} format={format} duration={1.3} delay={0.45} />
          </p>
          <p className="cb-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">
            <Delta v={delta} points={points} />
            <span className="max-sm:hidden">vs last month</span>
          </p>
        </div>
        <div
          className="flex h-11 w-[84px] flex-none items-end justify-end max-sm:hidden"
          aria-hidden="true"
        >
          {children}
        </div>
      </div>
      <button
        type="button"
        onClick={onMore}
        className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-[var(--cb-line-2)] pt-2.5 text-left text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] hover:decoration-current max-sm:text-xs"
      >
        {more}
      </button>
    </motion.article>
  );
}

function MiniBars({ values, delay }: { values: number[]; delay: number }) {
  const max = Math.max(...values);
  return (
    <span className="flex h-[42px] items-stretch gap-[5px]">
      {values.map((v, i) => (
        <span
          key={i}
          className="cb-well relative w-[13px] overflow-hidden rounded-[5px]"
        >
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{
              background:
                i === values.length - 1 ? "var(--cb-primary)" : "var(--cb-c2)",
            }}
            initial={{ y: "100%" }}
            animate={{ y: `${fillY(v * 0.92, max)}%` }}
            transition={{ duration: 1, ease: EXPO, delay: delay + i * 0.08 }}
          />
        </span>
      ))}
    </span>
  );
}

function Spark({ scope, delay }: { scope: Scope; delay: number }) {
  const id = useId().replace(/:/g, "");
  const r = revenue(scope, "cur");
  const pts = Array.from(
    { length: 8 },
    (_, i) => r[(MONTH - 7 + i + 12) % 12] ?? 0,
  );
  const lo = Math.min(...pts) * 0.9,
    hi = Math.max(...pts);
  const xy = pts.map(
    (v, i) => [4 + i * (76 / 7), 34 - ((v - lo) / (hi - lo)) * 28] as const,
  );
  const line = xy
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const end = xy[xy.length - 1] ?? [80, 20];
  return (
    <svg
      viewBox="0 0 84 40"
      className="h-10 w-[84px] overflow-visible"
      key={scope}
    >
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop
            offset="0"
            style={{ stopColor: "var(--cb-c1)", stopOpacity: 0.28 }}
          />
          <stop
            offset="1"
            style={{ stopColor: "var(--cb-c1)", stopOpacity: 0 }}
          />
        </linearGradient>
      </defs>
      <motion.path
        d={`${line} L80 40 L4 40 Z`}
        fill={`url(#${id}g)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: delay + 0.6 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.3, ease: IN_OUT, delay }}
      />
      <motion.circle
        cx={end[0]}
        cy={end[1]}
        r={3.2}
        fill="var(--cb-surface)"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.5, ease: BACK, delay: delay + 1.15 }}
      />
    </svg>
  );
}

function MiniRing({ share, delay }: { share: number; delay: number }) {
  return (
    <span className="relative h-[46px] w-[46px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--cb-well)"
        />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--cb-c3)"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: share }}
          transition={{ duration: 1.4, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-semibold">
        <Count
          value={share * 100}
          format={(n) => `${Math.round(n)}%`}
          duration={1.4}
          delay={delay}
        />
      </b>
    </span>
  );
}

function Equaliser({ values, delay }: { values: number[]; delay: number }) {
  return (
    <span className="flex h-[42px] items-stretch gap-[3px]">
      {values.map((v, i) => (
        <span
          key={i}
          className="cb-well relative w-[5px] overflow-hidden rounded-[3px]"
        >
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{
              background:
                i === values.length - 1 ? "var(--cb-primary)" : "var(--cb-c2)",
            }}
            initial={{ y: "100%" }}
            animate={{ y: `${fillY(v, 1)}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.04 }}
          />
        </span>
      ))}
    </span>
  );
}

const TICKS = 31;
const GAUGE_ARC = "M30 125 A90 90 0 0 1 210 125";
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
  const r1 = 104,
    r2 = i % 5 === 0 ? 113 : 109;
  return {
    x1: 120 + r1 * Math.cos(a),
    y1: 125 - r1 * Math.sin(a),
    x2: 120 + r2 * Math.cos(a),
    y2: 125 - r2 * Math.sin(a),
  };
});

/** One tweened value drives the arc, the knob, the ticks and the figure. */
function Gauge({ score, scoreD }: { score: number; scoreD: number }) {
  const id = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const v = useMotionValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (reduce) {
      v.set(score);
      return;
    }
    const c = animate(v, score, {
      duration: 1.7,
      delay: first.current ? 0.45 : 0,
      ease: IN_OUT,
    });
    first.current = false;
    return () => c.stop();
  }, [score, reduce, v]);
  const len = useTransform(v, (x) => x / 100);
  const kx = useTransform(
    v,
    (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI),
  );
  const ky = useTransform(
    v,
    (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI),
  );
  const txt = useTransform(v, (x) => String(Math.round(x)));
  const [lit, setLit] = useState(-1);
  useMotionValueEvent(v, "change", (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1;
    setLit((p) => (p === n ? p : n));
  });
  return (
    <div className="relative mx-auto mt-0.5 w-full max-w-[290px]">
      <svg
        viewBox="0 0 240 136"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={`Sales score ${score} of 100`}
      >
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: "var(--cb-c2)" }} />
            <stop offset=".55" style={{ stopColor: "var(--cb-c1)" }} />
            <stop offset="1" style={{ stopColor: "var(--cb-c4)" }} />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="var(--cb-primary)"
              strokeWidth={2}
              strokeLinecap="round"
              style={{
                opacity: i <= lit ? 0.85 : 0.14,
                transition: "opacity .25s",
              }}
            />
          ))}
        </g>
        <path
          d={GAUGE_ARC}
          fill="none"
          stroke="var(--cb-well)"
          strokeWidth={16}
          strokeLinecap="round"
        />
        <motion.path
          d={GAUGE_ARC}
          fill="none"
          stroke={`url(#${id}g)`}
          strokeWidth={16}
          strokeLinecap="round"
          style={{ pathLength: len }}
        />
        <motion.circle
          r={10}
          cx={kx}
          cy={ky}
          fill="var(--cb-surface)"
          stroke="var(--cb-primary)"
          strokeWidth={3}
        />
        <motion.circle r={4} cx={kx} cy={ky} fill="var(--cb-primary)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="flex items-center gap-1.5">
          <motion.b className="text-[34px] font-semibold leading-none tracking-[-0.035em]">
            {txt}
          </motion.b>
          <span className={`cb-delta ${scoreD < 0 ? "is-down" : ""}`}>
            <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />
            {scoreD >= 0 ? "+" : "−"}
            {Math.abs(scoreD)}
          </span>
        </p>
        <small className="cb-faint text-xs">of 100 points</small>
      </div>
    </div>
  );
}

function RevenueChart({ scope }: { scope: Scope }) {
  const [year, setYear] = useState<"cur" | "prev">("cur");
  const [pinned, setPinned] = useState(MONTH);
  const [shown, setShown] = useState(MONTH);
  const [capKey, setCapKey] = useState(0);
  const [entered, setEntered] = useState(false);
  const [plotRef, plot] = useSize<HTMLDivElement>();
  const colsRef = useRef<HTMLDivElement>(null);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const reduce = useReducedMotion();
  useEffect(() => {
    const t = window.setTimeout(() => setEntered(true), reduce ? 0 : 1500);
    return () => window.clearTimeout(t);
  }, [reduce]);
  const data = revenue(scope, year),
    prev = revenue(scope, "prev"),
    cur = revenue(scope, "cur");
  const max = axisMax(scope);
  const isFc = (i: number) => year === "cur" && i > MONTH;
  const done = data.filter((_, i) => !isFc(i));
  const avg = done.reduce((a, b) => a + b, 0) / done.length;
  const total = done.reduce((a, b) => a + b, 0) * 1000;
  const yr = year === "cur" ? YEAR : YEAR - 1;
  const v = data[shown] ?? 0;
  const yoy =
    year === "cur"
      ? ((cur[shown] ?? 0) - (prev[shown] ?? 1)) / (prev[shown] ?? 1)
      : null;
  const H = plot.h || 238;
  const barTop = (H * fillY(v, max)) / 100;
  const tipY = Math.max(-10, barTop - 96 - 14);
  const nearest = (x: number) => {
    const box = colsRef.current?.getBoundingClientRect();
    if (!box || !box.width) return shown;
    return Math.max(
      0,
      Math.min(11, Math.floor(((x - box.left) / box.width) * 12)),
    );
  };
  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const n =
      e.key === "ArrowRight"
        ? i + 1
        : e.key === "ArrowLeft"
          ? i - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? 11
              : -1;
    if (n < 0 || n > 11) return;
    e.preventDefault();
    setPinned(n);
    setShown(n);
    btns.current[n]?.focus();
  };
  const glide = entered
    ? { duration: 0.55, ease: EXPO }
    : { duration: 0.7, ease: EXPO, delay: 1.5 };
  return (
    <>
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Revenue{" "}
          <InfoDot
            text={`Monthly revenue. November and December ${YEAR} are the forecast.`}
          />
        </h2>
        <span className="cb-faint text-[12.5px] max-sm:order-3 max-sm:w-full">
          {money(total)}{" "}
          {year === "cur" ? "so far this year" : `in ${YEAR - 1}`}
        </span>
        <div className="ml-auto">
          <Segmented
            small
            label="Year"
            items={[
              { id: "prev", label: String(YEAR - 1) },
              { id: "cur", label: String(YEAR) },
            ]}
            value={year}
            onChange={(y) => setYear(y as "cur" | "prev")}
          />
        </div>
      </header>
      <div className="relative pb-7">
        <div ref={plotRef} className="relative h-[238px] max-sm:h-[210px]">
          {/* y axis: five dashed lines, labels count to the new scale */}
          <div
            className="absolute inset-0 flex flex-col justify-between"
            aria-hidden="true"
          >
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="relative h-0 pl-11 max-sm:pl-[38px]">
                <motion.i
                  className="block origin-left border-t border-dashed border-[var(--cb-line-2)]"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{
                    duration: 1.1,
                    ease: EXPO,
                    delay: 0.55 + i * 0.06,
                  }}
                />
                <span className="cb-faint absolute left-0 -top-2 w-9 text-right text-[11px] max-sm:w-8">
                  <Count
                    value={max * (1 - i / 4)}
                    format={(n) => (n < 0.5 ? "$0" : `$${Math.round(n)}k`)}
                    duration={0.9}
                  />
                </span>
              </div>
            ))}
          </div>
          {/* the dashed average line */}
          <motion.div
            className="pointer-events-none absolute left-11 right-0 top-0 z-[2] h-0 border-t-[1.5px] border-dashed border-[var(--cb-c4)] max-sm:left-[38px]"
            initial={{ opacity: 0, y: H }}
            animate={{ opacity: 1, y: H * (1 - avg / max) }}
            transition={{
              duration: 1,
              ease: EXPO,
              delay: entered ? 0.15 : 1.3,
            }}
            aria-hidden="true"
          >
            <span className="absolute -top-[21px] right-0 rounded-md bg-[var(--cb-sea-soft)] px-[7px] py-px text-[11px] font-semibold text-[var(--cb-sea)]">
              avg {moneyK(avg * 1000)}
            </span>
          </motion.div>
          <div
            ref={colsRef}
            role="group"
            aria-label={`Monthly revenue, ${yr}. Use the arrow keys to read each month.`}
            className="absolute inset-y-0 left-11 right-0 grid grid-cols-12 max-sm:left-[38px]"
            onPointerMove={(e) => {
              if (e.pointerType === "mouse") {
                const i = nearest(e.clientX);
                if (i !== shown) setShown(i);
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setShown(pinned);
            }}
            onClick={(e) => {
              const i = nearest(e.clientX);
              setPinned(i);
              setShown(i);
              setCapKey((k) => k + 1);
            }}
          >
            {/* the lens: one highlighted bar that glides between months */}
            <motion.div
              className="pointer-events-none absolute inset-y-0 left-0 z-[1] flex justify-center"
              style={{ width: "calc(100% / 12)" }}
              initial={{ x: "0%", opacity: 0 }}
              animate={{ x: `${shown * 100}%`, opacity: 1 }}
              transition={{
                x: glide,
                opacity: { duration: 0.3, delay: entered ? 0 : 1.4 },
              }}
              aria-hidden="true"
            >
              <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                <motion.span
                  className={`cb-lens absolute inset-0 rounded-full ${isFc(shown) ? "is-fc" : ""}`}
                  initial={{ y: "100%" }}
                  animate={{ y: `${fillY(v, max)}%` }}
                  transition={
                    entered
                      ? { duration: 0.6, ease: EXPO }
                      : { duration: 0.8, ease: EXPO, delay: 1.5 }
                  }
                >
                  <motion.span
                    key={capKey}
                    className="absolute left-1/2 top-[7px] -ml-[5px] h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,.3)]"
                    initial={{ scale: capKey ? 1.8 : 1 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.6, ease: BACK }}
                  />
                </motion.span>
              </span>
            </motion.div>
            {MONTHS.map((m, i) => (
              <button
                key={m}
                ref={(el) => {
                  btns.current[i] = el;
                }}
                type="button"
                tabIndex={i === pinned ? 0 : -1}
                aria-label={`${m} ${yr}: ${moneyK((data[i] ?? 0) * 1000)}${isFc(i) ? " forecast" : ""}`}
                onFocus={() => setShown(i)}
                onBlur={() => setShown(pinned)}
                onKeyDown={onKey(i)}
                className="group relative flex h-full justify-center rounded-[10px] focus-visible:outline-offset-[-2px]"
              >
                <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                  <motion.span
                    className={`absolute inset-0 rounded-full ${isFc(i) ? "cb-hatch-fc" : "cb-hatch"}`}
                    initial={{ y: "100%" }}
                    animate={{ y: `${fillY(data[i] ?? 0, max)}%` }}
                    transition={{
                      duration: entered ? 0.77 : 1.1,
                      ease: EXPO,
                      delay:
                        (entered ? 0.05 : 0.55) + i * (entered ? 0.03 : 0.045),
                    }}
                  />
                </span>
                <motion.span
                  className={`absolute -bottom-[25px] text-[11px] transition-colors ${i === shown ? "font-semibold" : "cb-faint"}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.5 + i * 0.03 }}
                >
                  {m}
                </motion.span>
              </button>
            ))}
            {/* the tooltip rides with the lens */}
            <motion.div
              className="pointer-events-none absolute left-0 top-0 z-[3]"
              style={{ width: "calc(100% / 12)" }}
              initial={{ x: "0%", y: tipY, opacity: 0, scale: 0.9 }}
              animate={{ x: `${shown * 100}%`, y: tipY, opacity: 1, scale: 1 }}
              transition={{
                x: glide,
                y: glide,
                opacity: { duration: 0.4, delay: entered ? 0 : 1.95 },
                scale: { duration: 0.5, ease: BACK, delay: entered ? 0 : 1.95 },
              }}
              aria-hidden="true"
            >
              <motion.div
                className="cb-tip absolute left-1/2 top-0 min-w-[164px] rounded-xl px-3 py-2.5 text-xs"
                initial={false}
                animate={{ x: `-${10 + (shown / 11) * 80}%` }}
                transition={glide}
              >
                <p className="mb-[7px] flex items-center justify-between gap-2 font-semibold">
                  <span>
                    {MONTHS[shown]} {yr}
                  </span>
                  {isFc(shown) && (
                    <em className="rounded-[5px] bg-[rgba(142,195,234,.25)] px-1.5 py-px text-[11px] not-italic">
                      Forecast
                    </em>
                  )}
                </p>
                <dl className="m-0 grid gap-1">
                  <div className="flex justify-between gap-[18px]">
                    <dt className="opacity-70">Revenue</dt>
                    <dd className="m-0 font-semibold">
                      <Count value={v * 1000} format={money} duration={0.6} />
                    </dd>
                  </div>
                  <div className="flex justify-between gap-[18px]">
                    <dt className="opacity-70">Orders</dt>
                    <dd className="m-0 font-semibold">
                      <Count
                        value={(v * 1000) / AOV[scope]}
                        format={num}
                        duration={0.6}
                      />
                    </dd>
                  </div>
                  <div className="flex justify-between gap-[18px]">
                    <dt className="opacity-70">vs last year</dt>
                    <dd
                      className={`m-0 font-semibold ${yoy === null ? "" : yoy >= 0 ? "is-up" : "is-down"}`}
                    >
                      {yoy === null
                        ? "—"
                        : `${yoy >= 0 ? "+" : "−"}${Math.abs(yoy * 100).toFixed(1)}%`}
                    </dd>
                  </div>
                </dl>
              </motion.div>
            </motion.div>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {MONTHS[shown]} {yr}: {money(v * 1000)} revenue
          {isFc(shown) ? " (forecast)" : ""}.
        </p>
      </div>
    </>
  );
}

function Heatmap({ scope }: { scope: Scope }) {
  const h = heat(scope);
  const max = Math.max(...h.flat());
  const level = (v: number) =>
    v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4));
  const [hot, setHot] = useState<{
    r: number;
    c: number;
    x: number;
    y: number;
  } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const busiest = h
    .flatMap((row, r) => row.map((v, c) => ({ v, r, c })))
    .sort((a, b) => b.v - a.v)[0];
  const show = (r: number, c: number, el: HTMLElement) => {
    const card = cardRef.current?.getBoundingClientRect();
    const rc = el.getBoundingClientRect();
    if (!card) return;
    setHot({
      r,
      c,
      x: rc.left - card.left + rc.width / 2,
      y: rc.top - card.top,
    });
  };
  return (
    <div ref={cardRef} className="relative">
      <header className="mb-3.5 flex min-h-8 items-center gap-2.5">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Visits by time{" "}
          <InfoDot text="When people visit the website and walk into the shops, last 4 weeks." />
        </h2>
        <div
          className="cb-faint ml-auto flex items-center gap-1 text-[11px]"
          aria-hidden="true"
        >
          <span className="mx-[3px]">0</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <i
              key={l}
              className={`h-3.5 w-3.5 rounded ${l >= 3 ? "max-sm:hidden" : ""}`}
              style={{ background: `var(--cb-heat-${l})` }}
            />
          ))}
          <span className="mx-[3px]">
            {max >= 1000 ? `${Math.round(max / 1000)}k+` : max}
          </span>
        </div>
      </header>
      <div
        className="grid grid-cols-[98px_repeat(7,minmax(0,1fr))] items-center gap-[7px] max-md:grid-cols-[50px_repeat(7,minmax(0,1fr))] max-md:gap-[5px]"
        role="img"
        aria-label={
          busiest
            ? `Busiest: ${DAYS[busiest.c]} ${DAYPARTS[busiest.r]} with ${num(busiest.v)} visits.`
            : "Visits by time"
        }
        onPointerLeave={() => setHot(null)}
      >
        <span />
        {DAYS.map((d) => (
          <span key={d} className="cb-faint text-center text-[11px]">
            {d}
          </span>
        ))}
        {h.map((row, r) => (
          <div key={r} className="contents">
            <span className="cb-faint whitespace-nowrap text-[11px]">
              <span className="max-md:hidden">{DAYPARTS[r]}</span>
              <span className="md:hidden">{DAYPART_SHORT[r]}</span>
            </span>
            {row.map((v, c) => {
              const dist = Math.hypot(r - 1.5, c - 3);
              return (
                <span
                  key={c}
                  className="h-8 max-md:h-[26px]"
                  onPointerEnter={(e) => show(r, c, e.currentTarget)}
                >
                  <motion.i
                    key={`${scope}`}
                    className="block h-full rounded-[10px] max-md:rounded-[7px]"
                    style={{
                      background: `var(--cb-heat-${level(v)})`,
                      boxShadow:
                        hot && hot.r === r && hot.c === c
                          ? "0 0 0 2px var(--cb-surface), 0 0 0 3.5px var(--cb-primary)"
                          : undefined,
                      transition: "background-color .35s, box-shadow .2s",
                    }}
                    initial={{ scale: 0.55, opacity: 0.4 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{
                      duration: 0.6,
                      ease: BACK,
                      delay: 0.1 + dist * 0.06,
                    }}
                  />
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <AnimatePresence>
        {hot && (
          <motion.div
            className="cb-tip pointer-events-none absolute left-0 top-0 z-[3] grid gap-px whitespace-nowrap rounded-[10px] px-[11px] py-[7px] text-xs"
            initial={{ opacity: 0, scale: 0.94, x: hot.x, y: hot.y - 52 }}
            animate={{ opacity: 1, scale: 1, x: hot.x, y: hot.y - 52 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{
              x: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
              y: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
              default: { duration: 0.25, ease: BACK },
            }}
            style={{ translateX: "-50%" }}
            aria-hidden="true"
          >
            <b className="font-semibold">
              {num(h[hot.r]?.[hot.c] ?? 0)} visits
            </b>
            <span className="opacity-70">
              {DAYS[hot.c]}, {DAYPARTS[hot.r]}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const GAP = 1.4;
function Donut({ scope }: { scope: Scope }) {
  const v = visitSplit(scope);
  const [focus, setFocus] = useState(-1);
  const segs = v.parts.map((part, index) => ({
    start:
      (v.parts.slice(0, index).reduce((sum, item) => sum + item.value, 0) /
        v.total) *
      100,
    len: (part.value / v.total) * 100,
  }));
  const big = v.parts.reduce(
    (b, p, j) => (p.value > (v.parts[b]?.value ?? 0) ? j : b),
    0,
  );
  const k = focus < 0 ? big : focus;
  const p = v.parts[k];
  return (
    <>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          {v.label}{" "}
          <InfoDot text="Visits this month and where they came from." />
        </h2>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_168px] items-center gap-[18px] max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="text-[26px] font-semibold leading-[1.1] tracking-[-0.025em]">
            <Count value={v.total} format={num} duration={1.3} delay={0.1} />
          </p>
          <p className="cb-faint mt-1.5 flex items-center gap-1.5 text-[12.5px]">
            vs last month <Delta v={v.delta} />
          </p>
          <ul className="m-0 mt-3.5 grid list-none gap-0.5 p-0">
            {v.parts.map((part, i) => (
              <li key={i}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  aria-label={`${part.label}: ${num(part.value)} (${Math.round((part.value / v.total) * 100)}%)`}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onFocus={() => setFocus(i)}
                  onBlur={() => setFocus(-1)}
                  onClick={() => setFocus((f) => (f === i ? -1 : i))}
                  className={`-ml-2 flex w-full items-center gap-[9px] rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-[var(--cb-well)] ${focus >= 0 && focus !== i ? "opacity-40" : ""}`}
                >
                  <i
                    className="h-2.5 w-2.5 flex-none rounded-[3px]"
                    style={{ background: `var(--cb-c${i + 1})` }}
                  />
                  <motion.span
                    key={`${scope}-${part.label}`}
                    className="cb-muted flex-1 text-left text-[12.5px]"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.1 + i * 0.05 }}
                  >
                    {part.label}
                  </motion.span>
                  <b className="text-[12.5px] font-semibold">
                    <Count
                      value={part.value}
                      format={num}
                      duration={1.1}
                      delay={0.1}
                    />
                  </b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative aspect-square w-[168px] max-sm:row-start-1 max-sm:w-40 max-sm:justify-self-center">
          <svg
            viewBox="0 0 160 160"
            className="block h-full w-full overflow-visible"
            role="img"
            aria-label={`${v.label} by source`}
          >
            <circle
              cx="80"
              cy="80"
              r="62"
              fill="none"
              stroke="var(--cb-well)"
              strokeWidth={20}
            />
            {segs.map((s, i) => (
              <motion.circle
                key={i}
                cx="80"
                cy="80"
                r="62"
                fill="none"
                strokeWidth={20}
                stroke={`var(--cb-c${i + 1})`}
                className="cursor-pointer"
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{
                  pathLength: Math.max(0, s.len - GAP) / 100,
                  rotate: -90 + (s.start + GAP / 2) * 3.6,
                  opacity: focus < 0 || focus === i ? 1 : 0.32,
                  scale: focus === i ? 1.06 : 1,
                }}
                transition={{
                  pathLength: {
                    duration: 1.1,
                    ease: IN_OUT,
                    delay: 0.2 + i * 0.18,
                  },
                  rotate: {
                    duration: 1.1,
                    ease: IN_OUT,
                    delay: 0.2 + i * 0.18,
                  },
                  default: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
                }}
                style={{ originX: "50%", originY: "50%" }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[26px] font-semibold leading-[1.1] tracking-[-0.03em]">
              <Count
                value={p ? (p.value / v.total) * 100 : 0}
                format={(n) => `${Math.round(n)}%`}
                duration={0.6}
              />
            </b>
            <small className="cb-faint text-xs">{p?.label}</small>
          </div>
        </div>
      </div>
    </>
  );
}

export function CorbelDashboard({ showLive }: { showLive: () => void }) {
  const storeName = "1stPrompts demo";
  const orders = useRef<HTMLDialogElement>(null);
  const onGo = (view: "orders" | "workspace") =>
    view === "orders" ? orders.current?.showModal() : showLive();
  const [scope, setScope] = useState<Scope>("all");
  const [exported, setExported] = useState(false);
  const k = KPI[scope];
  const r = revenue(scope, "cur");
  const rev = (r[MONTH] ?? 0) * 1000,
    prevRev = (r[MONTH - 1] ?? 1) * 1000;
  const last3 = [r[MONTH - 2] ?? 0, r[MONTH - 1] ?? 0, r[MONTH] ?? 0];
  const doExport = () => {
    const label = { all: "overview", online: "online", store: "in-store" }[
      scope
    ];
    const rows: (string | number)[][] = [
      [storeName, `Dashboard export (${label})`],
      [],
      ["Key figure", "Value"],
      ["Active sales", k.active],
      ["Revenue", rev],
      ["Units sold", k.units],
      ["Conversion rate", pct(k.conv, 1)],
      ["Sales score", k.score],
      [],
      ["Month", `Revenue ${YEAR} (USD)`],
      ...MONTHS.map((m, i) => [
        m + (i > MONTH ? " (forecast)" : ""),
        Math.round((r[i] ?? 0) * 1000),
      ]),
    ];
    const csv = rows
      .map((row) => row.map((c) => JSON.stringify(c)).join(","))
      .join("\n");
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `demo-${label}-${YEAR}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      window.alert("Export unavailable");
      return;
    }
    setExported(true);
    window.setTimeout(() => setExported(false), 1600);
  };
  return (
    <MotionConfig reducedMotion="user">
      <div className="demo flex flex-col gap-4">
        <dialog
          ref={orders}
          className="m-auto rounded-3xl p-6 bg-[var(--cb-float)] text-[var(--cb-text)] w-[min(94vw,520px)] backdrop:bg-black/40"
        >
          <div className="flex justify-between items-center mb-4">
            <b>Demo orders</b>
            <button className="cb-btn" onClick={() => orders.current?.close()}>
              Close
            </button>
          </div>
          {SEED_ORDERS.filter(
            (o) => scope === "all" || o.channel === scope,
          ).map((o) => (
            <div
              key={o.id}
              className="flex gap-3 py-2 border-b border-[var(--cb-line)]"
            >
              <span>
                {o.id} · {o.customer}
              </span>
              <span className="ml-auto">{STATUS_LABEL[o.status]}</span>
              <b>{money2(orderTotal(o))}</b>
            </div>
          ))}
        </dialog>
        <motion.div
          className="flex flex-wrap items-center justify-between gap-2.5"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
        >
          <div className="max-sm:flex-1 max-sm:[&>div]:w-full">
            <Segmented
              tabs
              label="Sales channel"
              items={SCOPES}
              value={scope}
              onChange={setScope}
            />
          </div>
          <p className="cb-faint flex items-center gap-1.5 text-[12.5px] max-md:hidden">
            <Clock size={15} aria-hidden="true" />
            October {YEAR}, month to date
          </p>
          <div className="flex gap-2 max-sm:w-full">
            <button
              type="button"
              className="cb-btn max-sm:flex-1"
              onClick={() => onGo("orders")}
            >
              <ShoppingCart size={16} aria-hidden="true" />
              Open orders
            </button>
            <button
              type="button"
              className="cb-btn cb-btn-ink max-sm:flex-1"
              onClick={doExport}
            >
              <motion.span
                key={String(exported)}
                initial={{ scale: 0.72 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.55, ease: BACK }}
                className="inline-flex"
              >
                {exported ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <Download size={16} aria-hidden="true" />
                )}
              </motion.span>
              Export
            </button>
          </div>
        </motion.div>

        <div
          className="@container"
          role="tabpanel"
          aria-label={SCOPES.find((s) => s.id === scope)?.label}
        >
          <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
            <section
              aria-label="Key figures"
              className="col-span-12 grid grid-cols-2 gap-4 max-sm:gap-2.5 @[760px]:grid-cols-4"
            >
              <KpiTile
                i={0}
                tone="sky"
                label="Active sales"
                tip="Value of orders placed but not yet delivered."
                value={k.active}
                format={money}
                delta={k.activeD}
                more="See orders"
                onMore={() => onGo("orders")}
              >
                <MiniBars values={last3} delay={0.45} />
              </KpiTile>
              <KpiTile
                i={1}
                tone="mint"
                label="Revenue"
                tip="Revenue this month across the channels shown."
                value={rev}
                format={money}
                delta={(rev - prevRev) / prevRev}
                more="See orders"
                onMore={() => onGo("orders")}
              >
                <Spark scope={scope} delay={0.45} />
              </KpiTile>
              <KpiTile
                i={2}
                tone="lemon"
                label="Units sold"
                tip="Items sold this month against the monthly target."
                value={k.units}
                format={num}
                delta={k.unitsD}
                more="Live dashboard"
                onMore={() => onGo("workspace")}
              >
                <MiniRing
                  share={Math.min(1, k.units / UNIT_TARGET[scope])}
                  delay={0.45}
                />
              </KpiTile>
              <KpiTile
                i={3}
                tone="coral"
                label="Conversion rate"
                tip="Share of visits that end in an order."
                value={k.conv}
                format={(n) => pct(n, 1)}
                delta={k.convD}
                points
                more="See orders"
                onMore={() => onGo("orders")}
              >
                <Equaliser values={EQ[scope]} delay={0.45} />
              </KpiTile>
            </section>

            <Land
              i={1}
              className="cb-ocean col-span-12 flex flex-col p-5 max-sm:p-4 @[700px]:grid @[700px]:grid-cols-2 @[700px]:items-center @[700px]:gap-x-6 @[1100px]:col-span-4 @[1100px]:flex"
              label="Sales performance"
            >
              <header className="mb-3.5 flex min-h-8 items-center @[700px]:col-span-2">
                <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  Sales performance{" "}
                  <InfoDot text="A score out of 100 from revenue, orders and conversion against plan." />
                </h2>
              </header>
              <Gauge score={k.score} scoreD={k.scoreD} />
              <div className="flex flex-col @[1100px]:contents">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={k.note[0]}
                    className="mt-4 grid gap-1"
                    aria-live="polite"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6, transition: { duration: 0.2 } }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <h3 className="text-sm font-semibold">{k.note[0]}</h3>
                    <p className="cb-muted text-[12.5px]">{k.note[1]}</p>
                  </motion.div>
                </AnimatePresence>
                <button
                  type="button"
                  onClick={() => onGo("workspace")}
                  className="mt-auto inline-flex items-center gap-1.5 self-start pt-3.5 text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] hover:decoration-current"
                >
                  View live dashboard{" "}
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </Land>

            <Land
              i={2}
              className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-8"
              label="Revenue"
            >
              <RevenueChart scope={scope} />
            </Land>

            <Land
              i={3}
              className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7"
              label="Visits by time"
            >
              <Heatmap scope={scope} />
            </Land>

            <Land
              i={4}
              className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-5"
              label="Visits"
            >
              <Donut scope={scope} />
            </Land>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
export function LiveTile({
  label,
  value,
  detail,
  tone,
  icon: Icon,
}: {
  label: string;
  value: number;
  detail: string;
  tone: "sky" | "mint" | "lemon" | "coral";
  icon: LucideIcon;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.article
      className={"cb-tile cb-" + tone}
      initial={reduce ? false : { y: 10 }}
      animate={{ y: 0 }}
      whileHover={reduce ? undefined : { y: -3 }}
    >
      <h2>{label}</h2>
      <div className="flex items-center justify-between my-2">
        <strong className="text-3xl">
          <Count value={value} format={num} />
        </strong>
        <Icon size={32} strokeWidth={1.5} />
      </div>
      <small>{detail}</small>
    </motion.article>
  );
}
