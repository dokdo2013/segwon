// 모바일 결과 시트: 끌어서 높이를 바꾼다(peek · half · full). 태블릿·PC(768px 이상)에서는 오른쪽 패널이라 아무것도 하지 않는다.
export type Snap = "peek" | "half" | "full";

const MOBILE = matchMedia("(max-width: 767.98px)");

export class Sheet {
  private snap: Snap = "peek";
  private el: HTMLElement;
  private grip: HTMLElement;
  private header: HTMLElement;
  private listeners: ((s: Snap, px: number) => void)[] = [];

  constructor(sheetId: string, gripId: string, headerSel: string) {
    this.el = document.getElementById(sheetId)!;
    this.grip = document.getElementById(gripId)!;
    this.header = document.querySelector<HTMLElement>(headerSel)!;
    this.bindDrag();
    new ResizeObserver(() => this.apply()).observe(this.header);
    addEventListener("resize", () => this.apply());
    MOBILE.addEventListener("change", () => this.apply());
    this.grip.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this.set(this.snap === "full" ? "peek" : this.snap === "peek" ? "half" : "full");
      }
    });
    this.apply();
  }

  get mobile(): boolean {
    return MOBILE.matches;
  }

  get state(): Snap {
    return this.snap;
  }

  onChange(cb: (s: Snap, px: number) => void) {
    this.listeners.push(cb);
  }

  /** 각 높이(px). peek은 머리글이 보일 만큼, full은 검색창 바로 아래까지. */
  heights(): Record<Snap, number> {
    const vh = innerHeight;
    const head = this.header.getBoundingClientRect().height;
    const full = Math.max(240, vh - head - 8);
    const peek = Math.min(full, document.body.classList.contains("has-result") ? 176 : 196);
    const half = Math.min(full, Math.max(peek + 60, Math.round(vh * 0.52)));
    return { peek, half, full };
  }

  /** 지도에서 시트가 가리지 않는 영역(지도 이동 때 쓴다) */
  covered(): { top: number; bottom: number; right: number } {
    if (!this.mobile) return { top: 0, bottom: 0, right: 0 };
    return { top: this.header.getBoundingClientRect().height, bottom: this.px(), right: 0 };
  }

  px(): number {
    return this.heights()[this.snap];
  }

  set(s: Snap) {
    this.snap = s;
    this.apply();
  }

  private apply(px?: number) {
    const root = document.documentElement.style;
    root.setProperty("--header-h", `${Math.round(this.header.getBoundingClientRect().height)}px`);
    if (!this.mobile) {
      root.setProperty("--sheet-h", "0px");
      this.el.removeAttribute("data-snap");
      return;
    }
    const h = px ?? this.px();
    root.setProperty("--sheet-h", `${Math.round(h)}px`);
    this.el.dataset.snap = this.snap;
    this.grip.setAttribute("aria-expanded", String(this.snap !== "peek"));
    if (px === undefined) for (const cb of this.listeners) cb(this.snap, h);
  }

  private bindDrag() {
    let startY = 0;
    let startH = 0;
    let lastY = 0;
    let lastT = 0;
    let v = 0;
    let moved = false;
    const down = (e: PointerEvent) => {
      if (!this.mobile) return;
      startY = lastY = e.clientY;
      lastT = performance.now();
      startH = this.px();
      v = 0;
      moved = false;
      this.el.classList.add("dragging");
      this.grip.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!this.el.classList.contains("dragging")) return;
      const now = performance.now();
      v = (e.clientY - lastY) / Math.max(1, now - lastT); // px/ms, 아래가 +
      lastY = e.clientY;
      lastT = now;
      if (Math.abs(e.clientY - startY) > 4) moved = true;
      const hs = this.heights();
      const h = Math.min(hs.full, Math.max(hs.peek - 40, startH - (e.clientY - startY)));
      this.apply(h);
    };
    const up = (e: PointerEvent) => {
      if (!this.el.classList.contains("dragging")) return;
      this.el.classList.remove("dragging");
      const hs = this.heights();
      if (!moved) {
        // 손잡이를 탭하면 다음 높이로
        this.set(this.snap === "peek" ? "half" : this.snap === "half" ? "full" : "peek");
        return;
      }
      const h = startH - (e.clientY - startY);
      let target: Snap;
      if (v > 0.6) target = h < hs.half ? "peek" : "half";
      else if (v < -0.6) target = h > hs.half ? "full" : "half";
      else {
        const order: Snap[] = ["peek", "half", "full"];
        target = order.reduce((a, b) => (Math.abs(hs[b] - h) < Math.abs(hs[a] - h) ? b : a));
      }
      this.set(target);
    };
    this.grip.addEventListener("pointerdown", down);
    this.grip.addEventListener("pointermove", move);
    this.grip.addEventListener("pointerup", up);
    this.grip.addEventListener("pointercancel", up);
  }
}
