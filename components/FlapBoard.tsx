import { useEffect, useRef, useState } from "preact/hooks";

/** Keep in step with --flip in home.css. */
const FLIP_MS = 78;

const motionAllowed = () =>
  globalThis.matchMedia("(prefers-reduced-motion: no-preference)").matches;

/**
 * One split-flap digit. The flaps only turn forwards, so 8 reaches 1 by way
 * of 9 and 0, the way a departure board does.
 */
function Flap(
  { digit, order, lap }: { digit: number; order: number; lap: number },
) {
  const [card, setCard] = useState({
    from: digit,
    to: digit,
    turn: 0,
    last: true,
  });
  const at = useRef(digit);
  const queue = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  function flip() {
    timer.current = undefined;
    if (!queue.current) return;
    queue.current--;
    const from = at.current;
    const to = at.current = (from + 1) % 10;
    const last = !queue.current;
    setCard(({ turn }) => ({ from, to, turn: turn + 1, last }));
    timer.current = setTimeout(flip, FLIP_MS);
  }

  function turn(flips: number, wait = 0) {
    queue.current += flips;
    timer.current ??= setTimeout(flip, wait);
  }

  useEffect(() => {
    const flips = (digit - at.current - queue.current % 10 + 20) % 10;
    if (!flips) return;
    if (motionAllowed()) return turn(flips);
    at.current = digit;
    setCard({ from: digit, to: digit, turn: 0, last: true });
  }, [digit]);

  useEffect(() => {
    if (lap) turn(10, order * 65);
  }, [lap]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const end = card.last ? " is-last" : "";
  return (
    <span
      class="flap"
      onPointerEnter={(event) => {
        if (
          event.pointerType === "mouse" && !queue.current && motionAllowed()
        ) turn(10);
      }}
    >
      <span class="flap-half">{card.to}</span>
      <span class="flap-half flap-lower">{card.from}</span>
      <span key={`fall-${card.turn}`} class={`flap-half flap-fall${end}`}>
        {card.from}
      </span>
      <span
        key={`land-${card.turn}`}
        class={`flap-half flap-lower flap-land${end}`}
      >
        {card.to}
      </span>
    </span>
  );
}

/** A number on a departure board. It turns over once when it's first seen. */
export default function FlapBoard({ value }: { value: string }) {
  const board = useRef<HTMLSpanElement>(null);
  const [lap, setLap] = useState(0);

  useEffect(() => {
    if (!board.current || !("IntersectionObserver" in globalThis)) return;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      if (motionAllowed()) setLap(1);
    }, { threshold: 0.8 });
    seen.observe(board.current);
    return () => seen.disconnect();
  }, []);

  const parts = [...value];
  return (
    <span ref={board} class="flap-board" aria-hidden="true">
      {parts.map((part, i) => {
        // Count from the right, so a new leading digit keeps the others.
        const key = parts.length - i;
        return /\d/.test(part)
          ? <Flap key={key} digit={Number(part)} order={i} lap={lap} />
          : <span key={key} class="flap-mark">{part}</span>;
      })}
    </span>
  );
}
