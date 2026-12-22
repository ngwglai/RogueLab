import {chapterCastCenters,type ClientBounds} from "./chapterBattleView";
import type { Run, Settings, Vec } from "../core/types";
import { TouchState, canvasPoint, touchAim, touchVisible } from "./touchState";
import { forestRRecastLocked } from "../core/forestCooldownCards";
import { forestDashReady } from "../core/forestMobilityCards";
import { forestCombat } from "../core/forestCombatState";
import { forestSkill } from "../data/forestSkills";
import { feiyeExtraQ } from "../core/forestFeiyeState";
import type { ForestNumbers } from "../core/forestCombatGrowth";
import {
  type AimSlot,
  aimPreview,
  lunaAdjustmentAvailable,
  TOUCH_AIM_DEAD_ZONE,
  dashDirection,
  sampleTouchAim,
  TouchCastGesture,
} from "./smartCast";

export class TouchControls {
  readonly state = new TouchState();
  private readonly aim = new TouchCastGesture();
  private commands = new Map<AimSlot, Vec | true>();
  private lunaCorrection?: Vec;
  private cancelZone?: HTMLElement;
  private wheel?: HTMLElement;
  enabled = false;
  private active = false;
  private stick?: HTMLElement;
  private held = new Map<number, HTMLElement>();
  private media = window.matchMedia?.("(any-pointer: coarse)");
  private mode: Settings["touchControls"] = "auto";
  constructor(
    private run: () => Run | undefined,
    private canvas: () => HTMLCanvasElement | undefined,
    private size: () => Vec,
    private unlock: () => void,
    private clientBounds?:()=>ClientBounds|undefined,
  ) {
    document.addEventListener("pointerdown", (e) => this.down(e));
    document.addEventListener("pointermove", (e) => this.move(e), {
      passive: false,
    });
    for (const name of [
      "pointerup",
      "pointercancel",
      "lostpointercapture",
    ] as const)
      document.addEventListener(name, (e) => this.up(e));
    document.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>(
        "[data-skill-slot],[data-dash]",
      );
      if (b && e.detail === 0 && this.active) {
        e.preventDefault();
        this.activate(b, this.enabled);
      }
    });
    window.addEventListener("blur", () => this.reset());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.reset();
    });
    window.addEventListener("resize", () => this.reset());
    window.visualViewport?.addEventListener("resize", () => this.reset());
    const change = () => this.configure(this.mode);
    if (this.media?.addEventListener)
      this.media.addEventListener("change", change);
    else this.media?.addListener?.(change);
  }
  configure(mode: Settings["touchControls"] = "auto") {
    this.mode = mode;
    const enabled = touchVisible(
      mode,
      !!this.media?.matches,
      navigator.maxTouchPoints || 0,
    );
    if (enabled !== this.enabled) this.reset();
    this.enabled = enabled;
    document.documentElement.classList.toggle("touch-controls", enabled);
  }
  setActive(active: boolean) {
    const changed = active !== this.active;
    if (!active && this.active) this.reset();
    this.active = active;
    document.documentElement.classList.toggle("touch-input-inactive", !active);
    if (changed && active) this.label();
  }
  reset() {
    this.state.reset();
    this.aim.reset();
    this.commands.clear();
    this.lunaCorrection=undefined;
    this.hideAim();
    for (const [id, element] of this.held) {
      element.classList.remove("pressed");
      try {
        if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
      } catch {
        /* Detached controls. */
      }
    }
    this.held.clear();
    const stick = this.stick;
    this.stick = undefined;
    if (stick) {
      stick.style.setProperty("--stick-x", "0px");
      stick.style.setProperty("--stick-y", "0px");
    }
    this.label();
  }
  private label() {
    const el = document.querySelector<HTMLElement>("[data-clear-aim]"),
      run = this.run();
    if (!el) return;
    if (run && forestCombat(run)) {
      el.textContent = "轻点技能自动 · 拖动手动瞄准";
      el.setAttribute("role", "status");
      el.tabIndex = -1;
      el.style.pointerEvents = "none";
      return;
    }
    el.removeAttribute("role");
    el.removeAttribute("tabindex");
    el.style.removeProperty("pointer-events");
    el.textContent = this.state.target
      ? "瞄准：定点 · 点击恢复自动"
      : "瞄准：自动 · 轻触战场定点";
  }
  private capture(el: HTMLElement, e: PointerEvent) {
    this.held.set(e.pointerId, el);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* Document listeners retain ownership when capture is unavailable. */
    }
  }
  private down(e: PointerEvent) {
    if (
      !this.active ||
      !this.run() ||
      (e.pointerType === "mouse" && e.button !== 0)
    )
      return;
    const target = e.target as HTMLElement;
    const joystick = target.closest<HTMLElement>("[data-joystick]");
    const button = target.closest<HTMLElement>("[data-skill-slot],[data-dash]");
    if (joystick && this.enabled) {
      e.preventDefault();
      e.stopPropagation();
      if (this.state.begin(e.pointerId)) {
        this.stick = joystick;
        this.capture(joystick, e);
        this.move(e);
        this.unlock();
      }
    } else if (button) {
      e.preventDefault();
      e.stopPropagation();
      if (this.held.has(e.pointerId)) return;
      const run = this.run()!;
      if (e.pointerType !== "mouse" && forestCombat(run)) {
        const a = this.slot(button);
        const correction=a!==undefined&&lunaAdjustmentAvailable(run,a);
        if (
          a === undefined ||
          (!correction && !this.ready(a, run)) ||
          !this.aim.begin(e.pointerId, a, { x: e.clientX, y: e.clientY },correction)
        )
          return;
        this.capture(button, e);
        button.classList.add("pressed");
        this.showAim(e.clientX, e.clientY);
        this.unlock();
      } else {
        this.capture(button, e);
        button.classList.add("pressed");
        this.activate(button, e.pointerType !== "mouse");
      }
    } else if (target.closest("[data-clear-aim]")) {
      e.preventDefault();
      this.state.target = undefined;
      this.label();
    } else if (
      this.enabled &&
      e.pointerType !== "mouse" &&
      target === this.canvas() &&
      !forestCombat(this.run()!)
    ) {
      const canvas = this.canvas()!;
      this.state.target = canvasPoint(
        { x: e.clientX, y: e.clientY },
        canvas.getBoundingClientRect(),
        this.size(),
        this.run()!.player,
      );
      this.label();
      this.unlock();
    }
  }
  private activate(button: HTMLElement, touch: boolean) {
    const run = this.run();
    if (!run || run.phase !== "playing") return;
    this.unlock();
    if (forestCombat(run)) {
      const a = this.slot(button);
      if (a !== undefined && this.ready(a, run)) this.commands.set(a, true);
      return;
    }
    const slot = button.dataset.skillSlot;
    const unavailable =
      slot === undefined
        ? run.player.dashCd > 0
        : run.player.cooldowns[Number(slot)] > 0;
    button.classList.toggle("unavailable", unavailable);
    if (unavailable) return;
    if (slot === undefined) this.state.dash = true;
    else this.state.skills.set(Number(slot), touch);
  }
  private move(e: PointerEvent) {
    if (e.pointerId === this.aim.held?.id && this.active) {
      e.preventDefault();
      const p = { x: e.clientX, y: e.clientY };
      this.aim.move(e.pointerId, p, this.overCancel(p));
      const held = this.aim.held!;
      if (this.wheel) {
        const d = Math.hypot(held.shift.x, held.shift.y),
          k = d ? Math.min(32, d) / d : 0;
        this.wheel.style.setProperty("--s-aim-x", held.shift.x * k + "px");
        this.wheel.style.setProperty("--s-aim-y", held.shift.y * k + "px");
      }
      if (this.cancelZone)
        this.cancelZone.style.background = held.cancel
          ? "#855879dd"
          : "#271f3ac9";
      return;
    }
    if (e.pointerId !== this.state.pointer || !this.stick || !this.active)
      return;
    e.preventDefault();
    const r = this.stick.getBoundingClientRect();
    this.state.move(
      e.pointerId,
      e.clientX - (r.left + r.width / 2),
      e.clientY - (r.top + r.height / 2),
      Math.min(r.width, r.height) * 0.34,
    );
    this.stick.style.setProperty("--stick-x", `${this.state.knob.x}px`);
    this.stick.style.setProperty("--stick-y", `${this.state.knob.y}px`);
  }
  private up(e: PointerEvent) {
    if (e.pointerId === this.aim.held?.id) {
      const p = { x: e.clientX, y: e.clientY };
      if (e.type === "pointerup")
        this.aim.move(e.pointerId, p, this.overCancel(p));
      const a = this.aim.release(e.pointerId, e.type === "pointerup", true),
        s = this.run();
      if (a && s && this.active) {
        if (a.correction) {
          if (a.drag && lunaAdjustmentAvailable(s,a.slot)) this.lunaCorrection=a.drag;
        } else if (this.ready(a.slot,s)) {
          // Ground skills keep angle and drag magnitude; existing direction skills and dash
          // retain their normalized vectors.
          const area=a.slot!=="dash" && forestSkill(s,a.slot)?.aim==="area";
          this.commands.set(a.slot, (area?a.drag:a.direction)||true);
        }
      }
      this.hideAim();
    }
    const el = this.held.get(e.pointerId);
    this.held.delete(e.pointerId);
    if (el && ![...this.held.values()].includes(el))
      el.classList.remove("pressed");
    if (this.state.end(e.pointerId)) {
      this.stick?.style.setProperty("--stick-x", "0px");
      this.stick?.style.setProperty("--stick-y", "0px");
      this.stick = undefined;
    }
  }
  private slot(button: HTMLElement): AimSlot | undefined {
    if (button.hasAttribute("data-dash")) return "dash";
    const p = Number(button.dataset.skillSlot);
    return p === 0 || p === 1 || p === 2 ? p : undefined;
  }
  private ready(slot: AimSlot, run: Run) {
    return (
      run.phase === "playing" &&
      (slot === "dash"
        ? forestDashReady(run)
        : (run.player.cooldowns[slot] <= 0 || slot===0&&!!feiyeExtraQ(run)) && (slot!==2||!forestRRecastLocked(run)))
    );
  }
  private lunaDrag(run:Run) {
    const h=this.aim.held;
    return h?.correction && !h.cancel && lunaAdjustmentAvailable(run,h.slot)
      && Math.hypot(h.shift.x,h.shift.y)>=TOUCH_AIM_DEAD_ZONE ? {...h.shift}:undefined;
  }
  lunaPreview(run:Run, growth?:ForestNumbers) {
    const drag=this.lunaDrag(run);
    return drag?sampleTouchAim(run,0,this.state.vector,drag,growth):undefined;
  }
  preview(run: Run, growth?: ForestNumbers) {
    const h = this.aim.held,
      p = run.player;
    if (!h || h.cancel || h.correction) return;
    if (h.slot === "dash") {
      const v = dashDirection(run, this.state.vector, h.shift);
      return aimPreview(run, h.slot, { x: p.x + v.x, y: p.y + v.y }, growth);
    }
    const drag = !!run.forestedCombat?.luna || forestSkill(run,h.slot)?.aim==="area"
      ? (Math.hypot(h.shift.x,h.shift.y)>=TOUCH_AIM_DEAD_ZONE ? h.shift : undefined)
      : h.shift;
    return aimPreview(run,h.slot,sampleTouchAim(run,h.slot,this.state.vector,drag,growth),growth);
  }
  private showAim(x: number, y: number) {
    this.hideAim();
    const wheel = document.createElement("div");
    const knob = document.createElement("i");
    wheel.setAttribute("aria-hidden", "true");
    wheel.setAttribute("data-touch-cast-wheel", "");
    const bounds=this.clientBounds?.(), centers=bounds?chapterCastCenters(x,y,bounds):undefined;
    const origin=centers?.wheel??{x,y};
    wheel.style.cssText = `position:fixed;z-index:60;pointer-events:none;border-radius:50%;box-sizing:border-box;width:100px;height:100px;left:${origin.x - 50}px;top:${origin.y - 50}px;border:2px solid #bcddd2bd;background:#25324955;`;
    knob.style.cssText =
      "position:absolute;top:33px;left:33px;border-radius:50%;width:30px;height:30px;border:1px solid #f4ffed;background:#81bca9dd;transform:translate(var(--s-aim-x,0px),var(--s-aim-y,0px))";
    wheel.append(knob);
    this.wheel = wheel;
    const cancel = document.createElement("div");
    cancel.setAttribute("data-touch-cancel", "");
    cancel.setAttribute("aria-label", "将技能拖入此处取消");
    cancel.innerHTML =
      '<b>×</b><small style="color:#fff5ef;opacity:.96;font-size:12px">取消</small>';
    const cx = centers?.cancel.x ?? Math.max(40, Math.min(window.innerWidth - 42, x + 39)),
      cy = centers?.cancel.y ?? Math.max(44, y - 115);
    cancel.style.cssText = `position:fixed;z-index:61;pointer-events:none;border-radius:50%;left:${cx - 36}px;top:${cy - 36}px;width:72px;height:72px;display:grid;place-content:center;text-align:center;color:#fff5ef;border:1px solid #e6c6d9bf;background:#271f3ac9;font-size:18px;line-height:1.05;`;
    this.cancelZone = cancel;
    document.body.append(wheel, cancel);
  }
  private overCancel(p: Vec) {
    const r = this.cancelZone?.getBoundingClientRect();
    return (
      !!r &&
      Math.hypot(p.x - r.left - r.width / 2, p.y - r.top - r.height / 2) <=
        r.width / 2
    );
  }
  private hideAim() {
    this.wheel?.remove();
    this.cancelZone?.remove();
    this.wheel = this.cancelZone = undefined;
  }
  consume(run: Run, growth?: ForestNumbers) {
    let dashAim: Vec | undefined;
    if (forestCombat(run)) {
      const skills = [false, false, false],
        skillAims: (Vec | undefined)[] = [];
      for (const [slot, val] of this.commands) {
        const drag = val === true ? undefined : val;
        if (slot === "dash")
          dashAim = dashDirection(run, this.state.vector, drag);
        else {
          skills[slot] = true;
          skillAims[slot] = sampleTouchAim(
            run,
            slot,
            this.state.vector,
            drag,
            growth,
          );
        }
      }
      const qCommand=this.commands.get(0),qNew=qCommand&&qCommand!==true?qCommand:undefined;
      this.commands.clear();
      const q=this.lunaCorrection;
      this.lunaCorrection=undefined;
      const armed=!!run.forestedCombat?.luna;
      return {
        ...(armed ? {forestQStick:{
          cast:qNew,
          steer:q&&lunaAdjustmentAvailable(run,0)?q:undefined,
          preview:this.lunaDrag(run),
        }}:{}),
        ...this.state.vector,
        skills,
        skillAims,
        dash: dashAim !== undefined,
        dashAim,
      };
    }
    const skills = [false, false, false],
      aims: (Vec | undefined)[] = [];
    for (const [slot, touch] of this.state.skills) {
      skills[slot] = true;
      if (touch)
        aims[slot] = touchAim(
          run,
          run.player.skills[slot],
          this.state.target,
          this.state.vector,
        );
    }
    this.state.skills.clear();
    const dash = this.state.dash;
    this.state.dash = false;
    return {
      x: this.state.vector.x,
      y: this.state.vector.y,
      skills,
      skillAims: aims,
      dash,
      dashAim,
      forestQStick:undefined,
    };
  }
}
