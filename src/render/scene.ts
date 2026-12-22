import {motif06,paintMark06,paintLane06} from "./hazards06";
import {selectArt05,bossPose05,heroPose05} from "../data/art05";
import {segmentDistance} from "../core/math";
import {arrivalBodyProgress04,rememberBossPose04,retiredBossBodies04,washedBossPoseTexture04} from "./v04BossLifecycle";
import {RangerGait04,rangerWalkFrame04,v04RangerWalkEnabled,v04WalkId} from "./v04RangerGait";
import {createChapterAmbientLayer04} from "./chapterAmbient04";
import {stepVisualEvents04} from "../core/chapterVisualEvents04";
import {appendV04TerrainKeys,v04TerrainDecoration,v04TerrainFloor,v04TerrainProp,v04TerrainWallRuns,terrainWallAnchorKey04} from "./v04TerrainSprites";
import {paintTerrainBoundary04,terrainPresentation04,terrainProp04,terrainPropTexture04} from "./chapterTerrainPaint04";
import {chapterClientToWorld,type ViewRect,CHAPTER_FIXED_STEP,CHAPTER_MAX_FRAME,CHAPTER_STEP_EPSILON,type ChapterViewSize} from "../input/chapterBattleView";
import {paintCavern05,paintAuthoredSkillVfx04,paintHostedCombatVfx04,paintHostilePrisms04,v04SkillVfxEnabled} from "./v04SkillVfx";
import {appendV04BossKeys,v04BossArtEnabled,v04BossAction,v04BossNeutral,v04OrdinaryEnemy} from "./v04BossArt";
import {drawTwinLance04,twinLanceTrace04} from "./v04TwinReadability";
import { liveV04PlayerFrame, v04PlayerArtEnabled, v04PlayerArtId } from "./v04PlayerArt";
import { twinRelease04 } from "../core/cavernTwins";
import { V04_TWIN_ART_IDS, v04TwinArtEnabled, v04TwinFrame, v04TwinPose } from "./v04TwinPose";
import {chapterPresentationMode} from "../core/chapterEdition";
import { paintChapterHostileCore, paintChapterProjectileHitPoint } from "./chapterProjectileGuides";
import { chapterDamageNumber, chapterOptionalParticle, chapterPlayerAlpha, type ChapterDisplayPrefs } from "../input/chapterDisplayPrefs";
import { chapterNativeSkillCode, type ChapterDesktopKeys, type ChapterKeyAction } from "../input/chapterDesktopKeys";
import { projectCastleMark } from "./castleMarkReadability";
import { castleSeriesState, cavernMultiRoute, gardenMultiRoute } from "../core/cavern25Context";
import { chapterEncounterArtKeys,cross25BodyArt } from "./cross25Art";
import { moonRingRadius } from "../core/castleMoonRings";
import { usesCastleBossWorld,worldCastleNotices } from "../core/castleBossWorld";
import { gardenWorldNotices,hasGardenContext } from "../core/gardenWorld";
import { twinLinkVisible } from "../core/cavernTwins";
import { cavernTelegraphs, hasCavernBossContext } from "../core/cavernWorld";
import { prismPath, queenOrbit } from "../core/cavernQueen";
import { paintForestBossReadability, paintTinaFlight } from "./forestBossReadability";
import { artTasks, experimentalRoleArtTasks } from "./prepareArt";
import {isExperimentalForestCharacter} from "../core/rulesets";
import { FOREST_LUNA_ID, FOREST_MEILU_ID, FOREST_FEIYE_ID } from "../data/characters";
import { lunaState } from "../core/forestLunaState";
import { feiyeExtraQ } from "../core/forestFeiyeState";
import { isFeiyeOrb,paintFeiyeOrb } from "./forestFeiyeVfx";
import { paintLunaCharge, paintLunaStrip } from "./forestLunaVfx";
import { startup, type Preparation } from "../services/preload";
import {
  EFFECT_SHEETS,
  FX_BUDGET,
  weaponEffect,
  impactFrame,
} from "../data/effects";
import { BattleFeedback } from "./battleFeedback";
import { paintBattleEffects, transientEffect } from "./battleEffects";
import type { TouchControls } from "../input/touchControls";
import { clampAim } from "../input/touchState";
import { DesktopSmartCast, desktopDashAim } from "../input/smartCast";
import { forestRRecastLocked } from "../core/forestCooldownCards";
import { forestCombat, forestShape } from "../core/forestCombatState";
import { paintForestPlayerVfx } from "./forestPlayerVfx";
import { paintForestUniversals } from "./forestUniversalEffects";
import { CharacterAnimation, MovementPose } from "./characterAnimation";
import {
  animationId,
  CHARACTER_SHEETS,
  FOREST_MOTION_SHEETS,
  forestMotionId,
  CHARACTER_ACTIONS,
} from "../data/characterAnimations";
import { ensureRevival, inPresentation, REVIVAL_RULES } from "../core/revival";
import { environment } from "../core/environment";
import { mapDefinition } from "../data/maps";
import { CASTLE_MAP_ID } from "../data/castleMap";
import { castleVisualState, paintCastleBackdrop, paintCastleEnemyOutline } from "./castleScene";
import Phaser from "phaser";
import { makeChapterEdgeDanger } from "./chapterEdgeDanger";
import type { Settings, Input, Vec, Zone } from "../core/types";
import { World } from "../core/world";
import { ASSET_IDS, assetPack, decodeImage } from "../services/assets";
import { defaultArt } from "./art";
import { ENEMIES, SKILLS, LIMITS } from "../data/content";
export class GameScene extends Phaser.Scene {
  world?: World;
  touch?: TouchControls;
  settings!: Settings;
  paused = true;
  ready = false;
  onReady?: () => void;
  showWorld = false;
  cavernQaArt = false;
  lunaQaArt = false;
  privateQaRoleArt?: string;
  gardenQaArt = false;
  castleBossQaArt = false;
  needsPaint = true;
  onFrame?: (dt: number) => void;
  onPause?: () => void;
  declare chapterDesktop?:ChapterDesktopKeys;
  declare chapterDisplay?:ChapterDisplayPrefs;
  declare private chapterOwnVfx?:Phaser.GameObjects.Graphics;
  chapterKeyAction(action:ChapterKeyAction,down:boolean){
    if(action==="pause"){
      if(!down||!this.world||this.world.s.phase!=="playing")return false;
      this.onPause?.();return true;
    }
    if(this.paused||this.world?.s.phase!=="playing")return false;
    if(action==="dash"){
      if(!down)return false;
      this.queued.dash=true;return true;
    }
    const code=chapterNativeSkillCode(action);
    if(!code)return true;
    const s=this.world.s;
    const ready=(i:number)=>(s.player.cooldowns[i]<=0||i===0&&!!feiyeExtraQ(s))&&
      !(i===0&&lunaState(s)?.q)&&(i!==2||!forestRRecastLocked(s));
    this.forestCast.configure(this.settings.desktopCast);
    if(down)this.forestCast.down(code,false,this.pointerAim(),ready);
    else this.forestCast.up(code,this.pointerAim(),ready);
    return true;
  }
  readonly characterAnimation = new CharacterAnimation();
  private movementPose = new MovementPose();
  private lastPosition = { x: 1800, y: 1800 };
  private ground?: Phaser.GameObjects.TileSprite;
  private rangerGait04=new RangerGait04();
  private ambient04?: ReturnType<typeof createChapterAmbientLayer04>;
  private terrainMaskShape04?: Phaser.GameObjects.Graphics;
  private terrainMask04?: Phaser.Display.Masks.GeometryMask;
  extraTasks: Preparation[] = [];
  onPrepared?: (warnings: string[]) => void | Promise<void>;
  private background!: Phaser.GameObjects.Graphics;
  private graphics!: Phaser.GameObjects.Graphics;
  private castleBackdrop?: Phaser.GameObjects.Graphics;
  private danger!: Phaser.GameObjects.Graphics;
  private friendly!: Phaser.GameObjects.Graphics;
  private forestWeaponsLayer!: Phaser.GameObjects.Graphics;
  private sprites: Phaser.GameObjects.Sprite[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private used = 0;
  private textUsed = 0;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private accumulator = 0;
  declare private chapterEdgeDanger?: ReturnType<typeof makeChapterEdgeDanger>;
  private battleView?:ChapterViewSize;
  private viewerHidden=false;
  private battleCanvasRect?:ViewRect;
  private battleClientPointer?:Vec;
  private cx = 1800;
  private cy = 1800;
  private queued = { dash: false, skills: [false, false, false] };
  private readonly forestCast = new DesktopSmartCast();
  private lunaMouseMoved = false;
  private readonly experimentalAssets = new Map<string,Promise<void>>();
  private readonly noteLunaPointer = (event:PointerEvent)=>{
    if(event.pointerType!=="mouse")return;
    this.battleClientPointer={x:event.clientX,y:event.clientY};
    if(!this.paused&&this.world&&lunaState(this.world.s)?.q)this.lunaMouseMoved=true;
  };
  clearQueuedInput() {
    this.queued = { dash: false, skills: [false, false, false] };
    this.forestCast.reset();
    this.lunaMouseMoved=false;
    if(chapterPresentationMode())this.chapterDesktop?.clear();
  }
  private get activeChapterDisplay(){return chapterPresentationMode()?this.chapterDisplay:undefined;}
  get viewWidth(){return this.battleView?.worldWidth??this.scale.width;}
  get viewHeight(){return this.battleView?.worldHeight??this.scale.height;}
  setBattleViewport(view:ChapterViewSize){
    this.battleView=view;
    if(this.world){this.cx=this.world.s.player.x;this.cy=this.world.s.player.y;}
    const surface=this.game.canvas;
    if(surface.width!==view.width||surface.height!==view.height)
      this.scale.resize(view.width,view.height);
    this.battleCanvasRect=surface.getBoundingClientRect();
    this.scale.updateBounds();
    const camera=this.cameras.main;
    camera.setViewport(0,0,view.width,view.height).setZoom(view.zoom).centerOn(view.worldWidth/2,view.worldHeight/2);
    this.needsPaint=true;
  }
  setBattleVisibility(hidden:boolean){
    if(this.viewerHidden===hidden)return;
    this.viewerHidden=hidden;
    this.accumulator=0;
    this.clearQueuedInput();
    this.needsPaint=!hidden;
  }
  private pointerAim() {
    const ptr = this.input.mousePointer;
    if(this.battleView){
      const rect=this.battleCanvasRect,client=this.battleClientPointer;
      if(rect&&client){
        const projected=chapterClientToWorld(client,rect,{center:{x:this.cx,y:this.cy},width:this.viewWidth,height:this.viewHeight});
        if(projected)return projected;
      }
      return {
        x:(ptr.x / this.battleView.width - .5) * this.viewWidth + this.cx,
        y:(ptr.y / this.battleView.height - .5) * this.viewHeight + this.cy,
      };
    }
    return {
      x: ptr.x - this.scale.width / 2 + this.cx,
      y: ptr.y - this.scale.height / 2 + this.cy,
    };
  }
  private readonly cancelForestCast = (event: MouseEvent) => {
    if (!this.paused && this.world && forestCombat(this.world.s) && this.forestCast.cancel())
      event.preventDefault();
  };
  private assetRevision = 0;
  private feedback = new BattleFeedback();
  private fxUsed = 0;
  private fxLimit = FX_BUDGET.high as number;
  constructor() {
    super("expedition");
  }
  create() {
    if(chapterPresentationMode())
      this.chapterEdgeDanger=makeChapterEdgeDanger(this.game.canvas);
    // Keep only the two safety textures needed before any world is painted.
    // Other legacy vectors are created lazily if their generated image is absent.
    for (const id of ["ui.gem", "map.ground"])
      this.textures.addCanvas(id, defaultArt(id));
    this.background = this.add.graphics().setDepth(-2);
    this.graphics = this.add.graphics().setDepth(0);
    this.danger = this.add.graphics().setDepth(12);
    this.friendly = this.add.graphics().setDepth(5);
    this.forestWeaponsLayer = this.add.graphics().setDepth(5);
    if(chapterPresentationMode())this.chapterOwnVfx=this.add.graphics().setDepth(4.9);
    this.keys = this.input.keyboard!.addKeys(
      "W,A,S,D,Q,E,R,SPACE,ESC",
      !(chapterPresentationMode()&&this.chapterDesktop),
    ) as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.keyboard!.on("keydown", (e: KeyboardEvent) => {
      if(chapterPresentationMode()&&this.chapterDesktop)return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(tag)) return;
      if (e.code === "Escape" && !e.repeat) this.onPause?.();
      if (this.paused || this.world?.s.phase !== "playing") return;
      if (e.code === "Space") {
        e.preventDefault();
        this.queued.dash = true;
      }
      const s = this.world.s;
      if (forestCombat(s)) {
        this.forestCast.configure(this.settings.desktopCast);
        this.forestCast.down(e.code, e.repeat, this.pointerAim(), (i) => (s.player.cooldowns[i] <= 0 || i===0&&!!feiyeExtraQ(s)) && !(i===0&&lunaState(s)?.q) && (i!==2||!forestRRecastLocked(s)));
      } else {
        const i = ["KeyQ", "KeyE", "KeyR"].indexOf(e.code);
        if (i >= 0 && !e.repeat) this.queued.skills[i] = true;
      }
    });
    this.input.keyboard!.on("keyup", (e: KeyboardEvent) => {
      if(chapterPresentationMode()&&this.chapterDesktop)return;
      const s = this.world?.s;
      if (s && forestCombat(s))
        this.forestCast.up(e.code, this.pointerAim(), (i) =>
          !this.paused && s.phase === "playing" && (s.player.cooldowns[i] <= 0 || i===0&&!!feiyeExtraQ(s)) && !(i===0&&lunaState(s)?.q) && (i!==2||!forestRRecastLocked(s)),
        );
    });
    this.game.canvas.addEventListener("contextmenu", this.cancelForestCast);
    this.game.canvas.addEventListener("pointermove",this.noteLunaPointer);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.ambient04?.destroy();
      this.ambient04=undefined;
      if(chapterPresentationMode()){
        this.chapterEdgeDanger?.destroy();
        this.chapterEdgeDanger=undefined;
      }
      this.game.canvas.removeEventListener("contextmenu", this.cancelForestCast);
      this.game.canvas.removeEventListener("pointermove",this.noteLunaPointer);
      this.forestCast.reset();
    });
    this.scale.on("resize", () => {
      this.needsPaint = true;
    });
    void startup(
      [
        ...artTasks(this.textures,this.cavernQaArt,this.gardenQaArt,this.castleBossQaArt),
        ...this.extraTasks,
        {
          name: "本地资源包",
          group: "资源工坊",
          prepare: () => this.reloadAssets(),
        },
      ],
      async (warnings) => {
        this.ready = true;
        this.onReady?.();
        await this.onPrepared?.(warnings);
      },
    ).catch((error) => {
      this.ready = false;
      console.error("远征启动失败", error);
    });
  }
  /** Private committed start/resume only; this adapter never mutates or advances the run. */
  async prepareChapterArt(s: import("../core/types").Run) {
    const keys=new Set(chapterEncounterArtKeys(s));
    if(s.chapterTerrain04&&v04TwinArtEnabled()){
      if(keys.has("cavern.enemy.narlie"))keys.add(V04_TWIN_ART_IDS[0]);
      if(keys.has("cavern.enemy.noya"))keys.add(V04_TWIN_ART_IDS[1]);
    }
    if(s.chapterTerrain04&&v04PlayerArtEnabled()){
      const id=v04PlayerArtId(s.character);
      if(id)keys.add(id);
    }
    if(s.chapterTerrain04&&v04BossArtEnabled())appendV04BossKeys(keys,s.environment?.mapId);
    const walk=s.chapterTerrain04&&v04RangerWalkEnabled()?v04WalkId(s.character):undefined;
    if(walk)keys.add(walk);
    selectArt05(keys,s);
    appendV04TerrainKeys(keys,s);
    if(!keys.size)return;
    await Promise.allSettled(artTasks(this.textures,false,false,false,keys).map(item=>item.prepare(0)));
    this.needsPaint=true;
  }
  setWorld(w: World) {
    this.rangerGait04.reset();
    this.needsPaint = true;
    this.world = w;
    if(this.battleView){this.cx=w.s.player.x;this.cy=w.s.player.y;}
    const role=w.s.character;
    if((this.privateQaRoleArt===role||this.lunaQaArt&&role===FOREST_LUNA_ID)&&forestCombat(w.s)&&isExperimentalForestCharacter(role)&&!this.experimentalAssets.has(role)){
      const task=Promise.allSettled(experimentalRoleArtTasks(this.textures,role).map(job=>job.prepare(0)));
      this.experimentalAssets.set(role,task.then(results=>{
        this.needsPaint=true;
        // Retry only on an explicit later session, never on the render tick.
        if(results.some(r=>r.status==="rejected"))this.experimentalAssets.delete(role);
      }));
    }
    this.feedback.reset(w.s);
    this.characterAnimation.reset();
    this.movementPose.reset();
    this.lastPosition = { x: w.s.player.x, y: w.s.player.y };
    this.cx = w.s.player.x;
    this.cy = w.s.player.y;
    this.accumulator = 0;
    this.clearQueuedInput();
  }
  async reloadAssets() {
    this.needsPaint = true;
    const rev = ++this.assetRevision;
    this.ground?.setVisible(false).setTexture("map.ground");
    for (const sprite of this.sprites)
      sprite.setVisible(false).setTexture("ui.gem");
    for (const a of ASSET_IDS) {
      const key = "custom:" + a.id;
      if (this.textures.exists(key)) this.textures.remove(key);
      const custom = assetPack.assets[a.id];
      if (!custom) continue;
      try {
        const img = await decodeImage(custom.data);
        if (rev !== this.assetRevision) return;
        if (custom.frames)
          this.textures.addSpriteSheet(key, img, {
            frameWidth: custom.frameWidth!,
            frameHeight: custom.frameHeight!,
            endFrame: custom.frames - 1,
          });
        else this.textures.addImage(key, img);
      } catch {
        /* Default key remains. */
      }
    }
    this.needsPaint = true;
  }
  inputState(): Input {
    const k = this.keys;
    const keyboard = (chapterPresentationMode()?this.chapterDesktop?.movement():undefined)??{
      x: Number(k.D.isDown) - Number(k.A.isDown),
      y: Number(k.S.isDown) - Number(k.W.isDown),
    };
    const w = this.world;
    if (w && forestCombat(w.s)) {
      const aim = this.pointerAim();
      const desktop = this.forestCast.consume();
      const touch = this.touch?.consume(w.s, w.forestNumbers());
      const forestQAim = lunaState(w.s)?.q && this.lunaMouseMoved ? aim:undefined;
      this.lunaMouseMoved=false;
      return {
        forestQAim,
        forestQStick:touch?.forestQStick
          ? {...touch.forestQStick,cast:desktop.skills[0]?undefined:touch.forestQStick.cast}:undefined,
        x: keyboard.x || keyboard.y ? keyboard.x : touch?.x || 0,
        y: keyboard.x || keyboard.y ? keyboard.y : touch?.y || 0,
        aim,
        skills: desktop.skills.map((pressed, i) => pressed || !!touch?.skills[i]),
        skillAims: desktop.skills.map((pressed, i) => pressed ? desktop.skillAims[i] : touch?.skillAims[i]),
        dash: this.queued.dash || !!touch?.dash,
        dashAim: this.queued.dash ? desktopDashAim(w.s, keyboard, aim) : touch?.dashAim,
      };
    }
    const touch = w && this.touch?.consume(w.s);
    return {
      x: keyboard.x || keyboard.y ? keyboard.x : touch?.x || 0,
      y: keyboard.x || keyboard.y ? keyboard.y : touch?.y || 0,
      aim: this.pointerAim(),
      skills: this.queued.skills.map(
        (pressed, i) => pressed || !!touch?.skills[i],
      ),
      skillAims: this.queued.skills.map((pressed, i) =>
        pressed ? undefined : touch?.skillAims[i],
      ),
      dash: this.queued.dash || !!touch?.dash,
    };
  }
  private sprite(
    id: string,
    p: Vec,
    size: number,
    angle = 0,
    alpha = 1,
    tint?: number,
    frame?: number,
    flip?: boolean,
    atlasFoot?: {aspect:number; originY:number; originX?:number},
  ) {
    const x = p.x - this.cx + this.viewWidth / 2,
      y = p.y - this.cy + this.viewHeight / 2;
    if (
      x < -size ||
      y < -size ||
      x > this.viewWidth + size ||
      y > this.viewHeight + size
    )
      return;
    const custom = assetPack.assets[id],
      key =
        custom && this.textures.exists("custom:" + id)
          ? "custom:" + id
          : this.textures.exists("builtin:" + id)
            ? "builtin:" + id
            : id;
    if (!this.textures.exists(key))
      this.textures.addCanvas(key, defaultArt(id));
    let sprite = this.sprites[this.used];
    if (!sprite) {
      sprite = this.add.sprite(0, 0, key);
      this.sprites.push(sprite);
    }
    this.used++;
    const sampleArt = id.startsWith("forest.player.") || id.startsWith("forest.enemy.");
    const cavernAnchor = id.startsWith("cavern.enemy.crystalQueen")||id.startsWith("garden.enemy.")||id.startsWith("castle.enemy.") ? 704/720 : null;
    sprite
      .setOrigin(atlasFoot?.originX??0.5, atlasFoot?.originY ?? cavernAnchor ?? (sampleArt ? 215 / 256 : 0.5))
      .setVisible(true)
      .setTexture(key)
      .setPosition(x + (custom?.x || 0), y + (custom?.y || 0))
      .setDisplaySize(size * (custom?.scale || 1) * (atlasFoot?.aspect ?? 1), size * (custom?.scale || 1))
      .setRotation(angle)
      .setAlpha(alpha)
      .setDepth(
        id === "ui.gem"
          ? -0.1
          : id.startsWith("map.")
            ? -0.5
            : id.startsWith("forest.player.") || id.startsWith("player.") || id.startsWith("animation.")
              ? 10
              : 2 + p.y / 10000,
      );
    sprite.setFlipX(
      flip ??
        (id.startsWith("player.") && (chapterPresentationMode()&&this.chapterDesktop?
          this.chapterDesktop.movement().x<0:this.keys.A.isDown && !this.keys.D.isDown)),
    );
    sprite.clearTint();
    if (tint) sprite.setTint(tint);
    if (
      frame !== undefined &&
      ((key.startsWith("builtin:") &&
        (atlasFoot || CHARACTER_SHEETS[id] || FOREST_MOTION_SHEETS[id] || EFFECT_SHEETS[id])) ||
        custom?.frames)
    )
      sprite.setFrame(frame);
    else if (custom?.frames && key.startsWith("custom:"))
      sprite.setFrame(
        Math.floor((this.world?.s.time || 0) * (custom.fps || 8)) %
          custom.frames,
      );
    return sprite;
  }
  private effectSprite = (
    name: string,
    p: Vec,
    width: number,
    height = width,
    angle = 0,
    alpha = 0.6,
    progress?: number,
    depth = 7,
    essential = false,
  ) => {
    if (!essential && this.fxUsed >= this.fxLimit) return false;
    const id = "vfx." + name,
      custom = assetPack.assets[id];
    if (
      !this.textures.exists("builtin:" + id) &&
      !this.textures.exists("custom:" + id)
    )
      return false;
    const sheet = custom
      ? custom.frames
        ? custom
        : undefined
      : EFFECT_SHEETS[id];
    const count = sheet?.frames || 1;
    const frame =
      count > 1
        ? impactFrame(
            progress ??
              (((this.world?.s.time || 0) *
                ((sheet as { fps?: number }).fps || 12)) %
                count) /
                count,
            count,
          )
        : undefined;
    const sprite = this.sprite(
      id,
      p,
      Math.max(width, height),
      angle,
      alpha,
      undefined,
      frame,
    );
    if (sprite) {
      sprite
        .setDisplaySize(
          width * (custom?.scale || 1),
          height * (custom?.scale || 1),
        )
        .setDepth(depth);
      if (!essential) this.fxUsed++;
    }
    return true;
  };
  private label(
    text: string,
    x: number,
    y: number,
    color = "#e6f9e9",
    size = 14,
  ) {
    let t = this.labels[this.textUsed];
    if (!t) {
      t = this.add.text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: size,
        color,
        stroke: "#14262d",
        strokeThickness: 3,
      });
      this.labels.push(t);
    }
    this.textUsed++;
    t.setVisible(true)
      .setText(text)
      .setPosition(
        x - this.cx + this.viewWidth / 2,
        y - this.cy + this.viewHeight / 2,
      )
      .setColor(color)
      .setFontSize(size)
      .setDepth(8)
      .setAlpha(0.85);
  }
  protected advanceSimulation(delta: number): {
    dt: number;
    simulated: boolean;
  } {
    const dt = Math.min(delta / 1000, CHAPTER_MAX_FRAME);
    if(this.battleView&&this.viewerHidden)return {dt:0,simulated:false};
    let simulated = false;
    if (
      this.world &&
      !this.paused &&
      ["dying", "reviving"].includes(this.world.s.phase)
    )
      this.world.advancePresentation(Math.min(delta / 1000, 0.25));
    if (this.world && !this.paused && this.world.s.phase === "playing") {
      this.accumulator += dt;
      let steps = 0;
      const epsilon=this.battleView?CHAPTER_STEP_EPSILON:0;
      const gait=this.world.s.chapterTerrain04&&v04RangerWalkEnabled()&&v04WalkId(this.world.s.character);
      while (this.accumulator+epsilon >= CHAPTER_FIXED_STEP && steps++ < 6) {
        if(this.battleView&&(this.paused||this.world.s.phase!=="playing"))break;
        const player=this.world.s.player,x=player.x,y=player.y;
        this.world.step(CHAPTER_FIXED_STEP, this.inputState());
        if(gait)this.rangerGait04.observe(player.x-x,player.y-y);
        simulated = true;
        this.queued = { dash: false, skills: [false, false, false] };
        this.accumulator = Math.max(0,this.accumulator-CHAPTER_FIXED_STEP);
      }
    } else {
      this.accumulator = 0;
      this.clearQueuedInput();
    }
    return { dt, simulated };
  }
  update(_time: number, delta: number) {
    if (!this.ready||this.battleView&&this.viewerHidden) return;
    const { dt, simulated } = this.advanceSimulation(delta);
    if(this.world?.s.chapterTerrain04&&!this.paused)stepVisualEvents04(this.world.s,dt);
    if (this.world) {
      const s = this.world.s,
        p = s.player;
      const dx = p.x - this.lastPosition.x,
        dy = p.y - this.lastPosition.y;
      this.movementPose.observe(dx, dy, simulated);
      if (!this.paused || inPresentation(s) || s.phase === "dead")
        this.characterAnimation.update(
          this.paused ? 0 : dt,
          s.phase,
          ensureRevival(s).elapsed,
          this.movementPose.moving,
          this.movementPose.x,
          this.world.poseEvents,
        );
      this.lastPosition = { x: p.x, y: p.y };
    }
    if (!this.showWorld) this.ambient04?.hide();
    if (this.world && this.showWorld && (!this.paused || this.needsPaint)) {
      this.cx = this.world.s.player.x;
      this.cy = this.world.s.player.y;
      this.draw();
      this.needsPaint = false;
    }
    this.onFrame?.(dt);
    if(chapterPresentationMode())
      this.chapterEdgeDanger?.refresh(this.world?.s,this.paused||!this.showWorld,{
        center:{x:this.cx,y:this.cy},width:this.viewWidth,height:this.viewHeight,
      });
  }
  private zonePath(
    g: Phaser.GameObjects.Graphics,
    z: Zone,
    x: number,
    y: number,
  ) {
    const h = z.shape;
    if (h?.kind === "bar" && this.world?.s.ruleset === "forest-sample-v1" && (z.kind === "forestBite" || z.kind === "forestHunt")) {
      // The moving wolf tests its body swept along this authored segment, not a rectangle.
      const a = h.angle, dx = Math.cos(a) * h.length / 2, dy = Math.sin(a) * h.length / 2,
        nx = -Math.sin(a) * z.r, ny = Math.cos(a) * z.r;
      g.moveTo(x - dx - nx, y - dy - ny);
      g.lineTo(x + dx - nx, y + dy - ny);
      g.arc(x + dx, y + dy, z.r, a - Math.PI / 2, a + Math.PI / 2, false);
      g.lineTo(x - dx + nx, y - dy + ny);
      g.arc(x - dx, y - dy, z.r, a + Math.PI / 2, a + 3 * Math.PI / 2, false);
    } else if (h?.kind === "bar") {
      const ca = Math.cos(h.angle),
        sa = Math.sin(h.angle);
      for (const [i, [a, b]] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].entries()) {
        const px = x + ((a * h.length) / 2) * ca - b * z.r * sa,
          py = y + ((a * h.length) / 2) * sa + b * z.r * ca;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
    } else if (h?.kind === "fan") {
      g.moveTo(x, y);
      g.arc(x, y, z.r, h.angle - h.halfAngle, h.angle + h.halfAngle, false);
    } else {
      g.moveTo(x + z.r, y);
      g.arc(x, y, z.r, 0, Math.PI * 2, false);
    }
    g.closePath();
  }
  private draw() {
    const w = this.world!,
      s = w.s,
      p = s.player,
      g = this.graphics,
      W = this.viewWidth,
      H = this.viewHeight;
    const low = this.settings.quality === "low";
    const display=this.activeChapterDisplay;
    const busy = low || s.enemies.length > 110 || s.bullets.length > 220;
    this.used = 0;
    this.textUsed = 0;
    this.fxUsed = 0;
    this.fxLimit = low ? FX_BUDGET.low : busy ? 64 : FX_BUDGET.high;
    this.feedback.observe(s);
    g.clear();
    const sx = (x: number) => x - this.cx + W / 2,
      sy = (y: number) => y - this.cy + H / 2;
    const env = environment(s),
      map = mapDefinition(env.mapId);
    const castle = env.mapId === CASTLE_MAP_ID && env.castleBell ? castleVisualState(s) : undefined;
    this.background.clear();
    const authoredTerrain=terrainPresentation04(s);
    if(authoredTerrain){
      this.background.fillStyle(0x141421).fillRect(0,0,W,H);
      this.terrainMaskShape04??=this.make.graphics({x:0,y:0},false);
      const mask=this.terrainMaskShape04;
      mask.clear().fillStyle(0xffffff).beginPath();
      for(const [i,p] of authoredTerrain.perimeter.entries()){
        if(i)mask.lineTo(sx(p.x),sy(p.y));else mask.moveTo(sx(p.x),sy(p.y));
      }
      mask.closePath().fillPath();
      this.terrainMask04??=mask.createGeometryMask();
      this.ambient04??=createChapterAmbientLayer04(this);
      if(s.layout06)this.ambient04.hide();else this.ambient04.refresh(s,{x:this.cx-W/2,y:this.cy-H/2,w:W,h:H},this.terrainMask04,busy);
    }else{
      this.ambient04?.hide();
      if(!castle)this.background.fillStyle(0xcddfc8).fillRect(0,0,W,H);
    }
    const textureReady=(id:string)=>this.textures.exists("builtin:"+id);
    const floor04=s.layout06?undefined:v04TerrainFloor(s,textureReady), wallRuns=v04TerrainWallRuns(s,textureReady);
    const readyProp=(p:Vec)=>{
      const feature=terrainProp04(s,p);
      return feature&&v04TerrainProp(s,feature,textureReady);
    };
    const drawReadyProp=(p:Vec)=>{
      if(wallRuns.covered.has(terrainWallAnchorKey04(p)))return true;
      const using=readyProp(p);
      if(!using)return false;
      const occludes=Math.hypot(p.x-s.player.x,p.y-s.player.y)<using.footprintDiameter/2+16;
      this.sprite(using.key,using.center,using.displaySize,0,occludes?.54:1,undefined,undefined,undefined,
        {aspect:1,originX:using.originX,originY:using.originY});
      return true;
    };
    const groundId = floor04?.key??(s.layout06&&castle?"map.eclipse.ground":map.ground),
      customGroundId = assetPack.assets[groundId] || castle ? groundId : "map.ground";
    const groundKey = this.textures.exists("custom:" + customGroundId)
      ? "custom:" + customGroundId
      : this.textures.exists("builtin:" + groundId)
        ? "builtin:" + groundId
        : !castle && this.textures.exists("builtin:map.ground")
          ? "builtin:map.ground"
          : undefined;
    if (groundKey) {
      this.ground ??= this.add
        .tileSprite(0, 0, W, H, groundKey)
        .setOrigin(0)
        .setDepth(-1);
      this.ground.setVisible(true).setAlpha(s.layout06?(castle?.82:.69):1).setTint(s.layout06?(castle?0xb1a9c5:map.id==="garden"?0xac9baf:map.id==="forest"?0x90abb7:0xc0bed9):0xffffff);
      if(authoredTerrain&&this.terrainMask04)this.ground.setMask(this.terrainMask04);
      else if(this.ground.mask)this.ground.clearMask();
      if (this.ground.texture.key !== groundKey)
        this.ground.setTexture(groundKey);
      if (this.ground.width !== W || this.ground.height !== H)
        this.ground.setSize(W, H);
      this.ground.setTileScale(floor04?floor04.tileWorldSize/this.ground.texture.getSourceImage().width:assetPack.assets[customGroundId]?.scale || 1);
      this.ground.tilePositionX =
        this.cx - W / 2 - (assetPack.assets[customGroundId]?.x || 0);
      this.ground.tilePositionY =
        this.cy - H / 2 - (assetPack.assets[customGroundId]?.y || 0);
    } else this.ground?.setVisible(false);
    if (castle) {
      // This pass is below every actor/projectile/preview. Darkness never grades the scene as a whole.
      this.castleBackdrop ??= this.add.graphics().setDepth(-0.5);
      this.castleBackdrop.clear().setVisible(true);
      if(authoredTerrain&&this.terrainMask04)this.castleBackdrop.setMask(this.terrainMask04);
      else if(this.castleBackdrop.mask)this.castleBackdrop.clearMask();
      paintCastleBackdrop(this.castleBackdrop, s, { x: this.cx - W / 2, y: this.cy - H / 2, w: W, h: H }, low, !!groundKey,rock=>!!readyProp(rock));
      for(const rock of s.rocks)drawReadyProp(rock);
    } else {
      this.castleBackdrop?.clear().setVisible(false);
      if(!s.layout06){
      g.lineStyle(1, 0x779c80, 0.055);
      for (
        let x = Math.floor((this.cx - W / 2) / 100) * 100;
        x < this.cx + W / 2;
        x += 100
      ) {
        g.lineBetween(sx(x), 0, sx(x), H);
      }
      for (
        let y = Math.floor((this.cy - H / 2) / 100) * 100;
        y < this.cy + H / 2;
        y += 100
      )
        g.lineBetween(0, sy(y), W, sy(y));
      for (
        let x = Math.floor((this.cx - W / 2) / 140) * 140;
        x < this.cx + W / 2 + 140;
        x += 140
      )
        for (
          let y = Math.floor((this.cy - H / 2) / 140) * 140;
          y < this.cy + H / 2 + 140;
          y += 140
        ) {
          const hash = Math.abs(Math.sin(x * 12.9 + y * 7.2));
          g.fillStyle(0x547956, 0.22);
          g.fillEllipse(sx(x + hash * 90), sy(y + hash * 90), 50 + hash * 30, 18);
          if (!low) {
            g.lineStyle(2, 0x75a080, 0.22);
            g.lineBetween(sx(x), sy(y), sx(x + 3), sy(y - 8));
            g.lineBetween(sx(x + 3), sy(y - 8), sx(x + 8), sy(y - 2));
            if (hash > 0.85)
              this.sprite(
                hash > 0.96
                  ? map.decor[0]
                  : hash > 0.92
                    ? map.decor[1]
                    : map.decor[2],
                { x: x + 36, y: y + 25 },
                hash > 0.92 ? 44 : 28,
              );
          }
        }
      }
      g.lineStyle(8, 0x7e9f80, 0.8);
      if(!s.chapterTerrain04)g.strokeRect(sx(0), sy(0), LIMITS.world, LIMITS.world);
      for (const rock of s.rocks) {
        if(drawReadyProp(rock))continue;
        const crystal =
          rock.crystalId && env.crystals.find((x) => x.id === rock.crystalId);
        const feature=terrainProp04(s,rock);
        this.sprite(
          crystal ? "map.cavern.crystal" : (feature&&terrainPropTexture04(feature.art))||map.rock,
          rock,
          feature ? rock.r * 2 : rock.r * 2.7,
          0,
          feature&&Math.hypot(rock.x-p.x,rock.y-p.y)<rock.r+16 ? .54 : 1,
          crystal
            ? crystal.type === "xp"
              ? 0xffe7a0
              : crystal.type === "blast"
                ? 0xffa6c7
                : undefined
            : undefined,
        );
        if (crystal) {
          g.lineStyle(
            2,
            crystal.type === "xp"
              ? 0xffe173
              : crystal.type === "blast"
                ? 0xff7999
                : 0x88daff,
            0.85,
          );
          g.strokeCircle(sx(rock.x), sy(rock.y), rock.r + 4);
        }
      }
    }
    // Decorations are not rocks. Keep the bridge above the floor and the
    // window outside the ground mask, below the boundary/actors/telegraphs.
    for(const feature of authoredTerrain?.features??[]){
      if(feature.solid)continue;
      const decor=v04TerrainDecoration(s,feature,textureReady);
      if(!decor)continue;
      this.sprite(decor.key,decor.center,decor.displaySize,0,1,undefined,undefined,undefined,
        {aspect:1,originX:decor.originX,originY:decor.originY})
        ?.setDepth(decor.layer==="under-actors"?-.6:-.4);
    }
    paintTerrainBoundary04(g,s,sx,sy);
    for(const wall of wallRuns.links){
      const distanceToWall=segmentDistance(p,wall.start,wall.end);
      this.sprite(wall.key,wall.center,wall.height,wall.angle,distanceToWall<wall.height*.5+16?.72:1,undefined,undefined,undefined,
        {aspect:wall.length/wall.height,originY:.5})?.setDepth(.2);
    }
    for (const candy of env.candies) {
      this.sprite("map.candy." + candy.kind, candy, 35);
      this.label(
        (
          {
            speed: "移速+",
            haste: "攻速+",
            heal: "回复",
            xp: "经验",
            slow: "减速",
            weak: "伤害−",
          } as Record<string, string>
        )[candy.kind] || "糖果",
        candy.x - 16,
        candy.y - 32,
        candy.kind === "slow" || candy.kind === "weak" ? "#ffabd5" : "#fff0b0",
        12,
      );
    }
    for (const f of env.fields) {
      const color =
        f.kind === "eclipse"
          ? 0xff687f
          : f.kind === "shield"
            ? 0x79d8ff
            : 0xffd896;
      this.sprite(
        "map.magicCircle",
        f,
        f.r * 2,
        s.time * 0.1,
        f.delay > 0 ? 0.13 : 0.3,
      );
      g.fillStyle(color, f.delay > 0 ? 0.07 : 0.14);
      g.fillCircle(sx(f.x), sy(f.y), f.r);
      g.lineStyle(3, color, 0.8);
      g.strokeCircle(sx(f.x), sy(f.y), f.r);
      this.label(
        f.kind === "eclipse"
          ? "⚠ 月蚀"
          : f.kind === "shield"
            ? "星辉护盾"
            : "月光强化",
        f.x - 30,
        f.y - f.r - 16,
        f.kind === "eclipse" ? "#ffb3c1" : "#f9edca",
        12,
      );
    }
    for (const gem of s.gems) {
      if (assetPack.assets["ui.gem"])
        this.sprite("ui.gem", gem, gem.value > 40 ? 22 : 14, 0, 0.6);
      const x = sx(gem.x),
        y = sy(gem.y),
        r = gem.value > 40 ? 7 : 4;
      g.fillStyle(0xdfff38, 0.18 + 0.08 * Math.sin(s.time * 3 + gem.x));
      g.fillCircle(x, y, r + 5);
      g.fillStyle(0x24301a, 1);
      g.fillCircle(x, y, r + 2);
      g.fillStyle(0xe2ff40, 1);
      g.fillCircle(x, y, r);
      g.fillStyle(0xffffdf, 1);
      g.fillCircle(x - 1, y - 1, 1.5);
    }
    for (const drop of s.rewardDrops || []) {
      const x = sx(drop.x),
        y = sy(drop.y),
        color = drop.kind === "positive" ? 0xffdc8a : 0xef83c1;
      g.fillStyle(0x172b2d, 1);
      g.fillRoundedRect(x - 15, y - 19, 30, 38, 5);
      g.lineStyle(3, color, 1);
      g.strokeRoundedRect(x - 15, y - 19, 30, 38, 5);
      g.lineBetween(x - 7, y, x + 7, y);
      if (drop.kind === "positive") g.lineBetween(x, y - 7, x, y + 7);
    }
    for (const z of s.zones) {
      if (z.enemy) continue;
      const x = sx(z.x),
        y = sy(z.y),
        color = z.enemy
          ? 0xff867c
          : SKILLS[z.kind as keyof typeof SKILLS]?.color || 0xa0eac8;
      g.fillStyle(color, z.delay > 0 ? 0.04 : 0.07);
      g.fillCircle(x, y, z.r);
      g.lineStyle(4, 0xb7eaff, z.delay > 0 ? 0.85 : 0.65);
      g.strokeCircle(x, y, z.r);
      if (z.enemy && z.delay > 0) {
        g.lineStyle(2, 0xffd4a1, 0.8);
        g.strokeCircle(x, y, z.r * Math.max(0.05, 1 - z.delay / 1.6));
      }
      if (z.kind === "crystalBeam" && z.delay <= 0)
        this.sprite("projectile.crystal", z, 50, 0, 0.8);
      if (!z.enemy && assetPack.assets["skill." + z.kind])
        this.sprite("skill." + z.kind, z, z.r * 2, 0, 0.6);
      else if (!z.enemy && (z.kind === "bloom" || z.kind === "ward"))
        this.sprite("effect." + z.kind, z, z.r * 2, 0, 0.25);
    }
    if(usesCastleBossWorld(s)){
      const colors={red:0xff736f,blue:0x70bcff,yellow:0xffd374,violet:0xc285ff,orange:0xff9c5a,green:0x7cdfa5};
      for(const e of s.enemies){
        const late=e.castleLate;
        if(e.hp>0&&late?.kind==="selena"&&late.wave){
          const w=late.wave,t=late.t-w.at,x=sx(w.plan.origin.x),y=sy(w.plan.origin.y);
          for(const r of w.plan.rings){
            if(t>r.end)continue;
            const active=t>=r.start,color=late.finale==="chant"?0xffd77f:0xcea5ff;
            const radius=moonRingRadius(r,t);
            g.lineStyle(active?Math.min(20,r.band*2):2,color,active?.85:.43);
            g.beginPath();g.arc(x,y,radius,r.gap+r.halfGap,r.gap+Math.PI*2-r.halfGap,false);g.strokePath();
            for(const a of [r.gap-r.halfGap,r.gap+r.halfGap]){
              const cx=x+Math.cos(a)*radius,cy=y+Math.sin(a)*radius;
              g.fillStyle(0xfff3ce,.91);g.fillCircle(cx,cy,4);
            }
          }
        }
        const b=e.castleBoss;if(!b||e.hp<=0)continue;
        if(b.kind==="eina"){
          for(const x of b.pigment){
            g.fillStyle(colors[x.color],Math.min(.35,x.ttl*.1));g.fillCircle(sx(x.p.x),sy(x.p.y),x.r);
            g.lineStyle(2,colors[x.color],.67);g.strokeCircle(sx(x.p.x),sy(x.p.y),x.r);
          }
          for(const x of b.mix){
            const c=colors[x.kind];g.lineStyle(3,c,.8);
            g.strokeCircle(sx(x.p.x),sy(x.p.y),x.kind==="green"?Math.min(26,9+x.age*6):12);
          }
        }else{
          for(const x of b.instruments){
            g.fillStyle(0x45286d,.94);g.fillCircle(sx(x.p.x),sy(x.p.y),17);
            this.label(({violin:"琴",piano:"键",drum:"鼓",harp:"弦",flute:"笛"} as const)[x.name],x.p.x-8,x.p.y-12,"#f8d7ff",16);
          }
        }
      }
      for(const t of worldCastleNotices(s)){
        const x=sx(t.p.x),y=sy(t.p.y),color=t.keys.includes("staff:safe")?0xada9d5:t.keys.includes("blue")?0x8fc9ff:t.keys.includes("red")?0xff9a82:t.keys.includes("solo:next")?0x9cffba:0xffdf9e;
        g.lineStyle(2,color,.94);
        if(t.kind==="frame")g.strokeRect(x-t.r,y-t.r,2*t.r,2*t.r);
        else if(t.end){
          if(t.keys==="mia-arc"){
            const a=Math.atan2(t.end.y-t.p.y,t.end.x-t.p.x);
            g.beginPath();g.moveTo(x,y);g.arc(x,y,151,a-.71,a+.71,false);g.lineTo(x,y);g.strokePath();
          }else{
            if(t.keys.startsWith("selena-")||t.keys==="mia-beam")g.lineStyle(Math.max(2,t.r*2),color,t.eta>0?.36:.72);
            g.lineBetween(x,y,sx(t.end.x),sy(t.end.y));
            if(t.keys==="selena-mark"&&t.heading&&t.center){
              const view={center:{x:this.cx,y:this.cy},width:this.viewWidth,height:this.viewHeight};
              const marks=projectCastleMark(t.center,t.heading,view);
              if(marks){
                for(const [key,glyph,fill,ink] of [["sun","☀",0x7f6428,"#fff0a3"],["moon","☾",0x353973,"#ced1ff"]] as const){
                  const a=marks[key];
                  g.fillStyle(fill,.92);g.fillCircle(sx(a.x),sy(a.y),14);
                  this.label(glyph,a.x-8,a.y-11,ink,21);
                }
              }else{
                const who=s.player,side=(who.x-t.center.x)*t.heading.x+(who.y-t.center.y)*t.heading.y>=0?"sun":"moon";
                const title=t.mark==="moon"?"☾ 月：留在暗侧":"☀ 日：留在亮侧";
                const text=title+(side===t.mark?" · 位置正确":" · 位置错误")+" · "+t.eta.toFixed(1);
                const px=view.center.x-view.width/2+12,py=view.center.y-view.height/2+78;
                g.fillStyle(0x18182b,.94);g.fillRoundedRect(sx(px)-4,sy(py)-2,212,25,6);
                this.label(text,px,py,"#fff1d2",14);
              }
            }
          }
        }
        else {
          g.strokeCircle(x,y,t.r);
          if(s.layout06&&t.kind==="disc")paintMark06(g,x,y,t.r,t.keys==="beat"?"note":t.keys.startsWith("selena")?"nova":t.keys.startsWith("mia")?"mirror":"ink",t.eta,s.time);
          if(t.keys.startsWith("flood:")){
            const symbol=t.keys.endsWith(":red")?"△":t.keys.endsWith(":blue")?"◇":"○";
            this.label(symbol,t.p.x-7,t.p.y-9,"#fff4da",16);
          }
        }
        if(t.index!==undefined&&(t.keys==="beat"||t.keys.startsWith("solo")||t.keys.startsWith("selena-")))
          this.label(String(t.index),t.p.x-7,t.p.y-11,"#f9ecff",15);
      }
    }
    if(hasGardenContext(s)){
      const sweetColors={pink:0xff9ac5,green:0x70e499,gold:0xffdc7b,blue:0x90d7ff};
      for(const sweet of castleSeriesState(s)?.sweets??[]){
        const x=sx(sweet.p.x),y=sy(sweet.p.y);
        g.fillStyle(sweetColors[sweet.sweet],.89).fillCircle(x,y,10);
        g.lineStyle(2,0xfff0de,.95).strokeCircle(x,y,10);
      }
      const tint={green:0x70e499,gold:0xffdc7b,pink:0xff9ac5,blue:0x90d7ff,purple:0xa374e0,gray:0xa9a7b7,poison:0xc965ff,bomb:0xff7549};
      for(const e of s.enemies){
        const n=e.gardenNicole,a=e.gardenAili;
        if(n&&e.hp>0){
          const colors={red:0xff767a,blue:0x86dfff,yellow:0xffdf79,black:0xbaa7df};
          for(const b of n.boxes){
            const x=sx(b.p.x),y=sy(b.p.y),color=colors[b.kind];
            g.fillStyle(color,.84);g.fillRect(x-11,y-11,22,22);
            g.lineStyle(2,color,.36+.2*Math.sin(s.time*14));
            if(b.kind==="blue"){g.lineBetween(x-116,y,x+116,y);g.lineBetween(x,y-116,x,y+116);}
            else if(b.kind==="yellow")for(let j=0;j<8;j++){const a=j*Math.PI/4;g.lineBetween(x,y,x+Math.cos(a)*134,y+Math.sin(a)*134);}
            else {
              const radius=b.kind==="black"?72:94;
              g.strokeCircle(x,y,radius);
              if(s.layout06)paintMark06(g,x,y,radius,"gear",b.fuse,s.time);
            }
            this.label(Math.max(0,b.fuse).toFixed(1),b.p.x-10,b.p.y-28,"#fff0c7",14);
          }
          if(n.mode==="telltale"){
            g.lineStyle(3,0xffdd92,.88);g.strokeCircle(sx(n.aim.x),sy(n.aim.y),36);
          }
          if(n.mode==="wind"){
            g.lineStyle(3,0xfde68d,.95);g.strokeCircle(sx(e.x),sy(e.y),e.r+8);
          }
        }
        if(a&&e.hp>0){
          const active=a.puppets.find(p=>p.id===a.control&&p.hp>0);
          const host=a.puppets.find(p=>p.id===a.possess&&p.hp>0);
          const soul=a.puppets.find(p=>p.id===a.soul?.to&&p.hp>0);
          const linked=a.puppets.find(p=>p.id===a.link?.to&&p.hp>0);
          for(const shop of a.shops){
            g.fillStyle(0x533152,.9);g.fillRoundedRect(sx(shop.p.x)-19,sy(shop.p.y)-19,38,38,6);
            g.lineStyle(2,0xffbfdf,.8);g.strokeRoundedRect(sx(shop.p.x)-19,sy(shop.p.y)-19,38,38,6);
          }
          if(active){g.lineStyle(2,0xf28fca,.84);g.lineBetween(sx(e.x),sy(e.y),sx(active.p.x),sy(active.p.y));}
          if(linked){g.lineStyle(3,0xffa3cd,.88);g.lineBetween(sx(s.player.x),sy(s.player.y),sx(linked.p.x),sy(linked.p.y));}
          if(soul){
            const t=Math.min(1,(a.soul?.progress??0)/.88);
            g.lineStyle(2,0xeab9ff,.52);g.lineBetween(sx(e.x),sy(e.y),sx(soul.p.x),sy(soul.p.y));
            g.fillStyle(0xffe5fc,1);g.fillCircle(sx(e.x+(soul.p.x-e.x)*t),sy(e.y+(soul.p.y-e.y)*t),5);
          }
          if(host){g.lineStyle(3,0xffdc79,.95);g.strokeCircle(sx(host.p.x),sy(host.p.y),21);this.label("♛",host.p.x-8,host.p.y-32,"#ffe697",18);}
          if(a.mode==="finale")for(const puppet of a.puppets)if(puppet.hp>0&&!puppet.severed){g.lineStyle(3,0xffc49e,.83);g.strokeCircle(sx(puppet.p.x),sy(puppet.p.y),25);}
        }
        const b=e.gardenBoss;if(e.hp<=0||!b)continue;
        if(b.kind==="mimi"){
          for(const x of b.drops)if(x.ttl>0){
            g.fillStyle(tint[x.kind],x.reversing?.55+.4*Math.sin(s.time*28):.94);
            g.fillCircle(sx(x.p.x),sy(x.p.y),9);
            g.lineStyle(2,tint[x.kind],.65);g.strokeCircle(sx(x.p.x),sy(x.p.y),13);
          }
          for(const x of b.rolls){g.fillStyle(0xfa63a6,.9);g.fillCircle(sx(x.p.x),sy(x.p.y),17);}
          for(const x of b.pools){g.fillStyle(0xac6033,.36);g.fillCircle(sx(x.p.x),sy(x.p.y),x.r);}
        }else{
          for(const x of b.trails){g.fillStyle(0xffe0a0,.31);g.fillCircle(sx(x.p.x),sy(x.p.y),x.r);}
          const ix=sx(e.x)-25,iy=sy(e.y)-e.r-40;
          g.fillStyle(0x281a2b,.85);g.fillRect(ix,iy,50,5);
          g.fillStyle(b.move==="stuffed"?0xff725b:0xffc579,.95);g.fillRect(ix,iy,50*b.fullness/100,5);
        }
      }
      for(const t of gardenWorldNotices(s)){
        const x=sx(t.at.x),y=sy(t.at.y),c=t.key==="feast"?0xff85b8:t.key==="cream"?0xffe38e:0xffc478;
        g.lineStyle(2,c,.92);
        if(t.shape==="fan"&&t.aim){
          const a=Math.atan2(t.aim.y,t.aim.x),half=t.key==="cream"?.48:.63;
          g.beginPath();g.moveTo(x,y);g.arc(x,y,t.r,a-half,a+half,false);g.closePath();g.strokePath();
        }else if(t.shape==="path"&&t.aim)g.lineBetween(x,y,x+t.aim.x*185,y+t.aim.y*185);
        else {
          g.strokeCircle(x,y,t.r);
          if(s.layout06)paintMark06(g,x,y,t.r,t.key==="leap"?"nova":"candy",t.eta,s.time);
        }
      }
    }
    if(hasCavernBossContext(s)){
      const beam=(a:{x:number;y:number},b:{x:number;y:number},width:number,alpha:number)=>{
        g.lineStyle(width,0x99d6ff,alpha);g.lineBetween(sx(a.x),sy(a.y),sx(b.x),sy(b.y));
      };
      for(const t of cavernTelegraphs(s)){
        g.lineStyle(2,0xffbd70,.95);
        if(t.end&&t.kind==="capsule"){
          beam(t.at,t.end,t.r*2,.16);g.fillStyle(0xffbd70,.11);
          g.fillCircle(sx(t.at.x),sy(t.at.y),t.r);g.fillCircle(sx(t.end.x),sy(t.end.y),t.r);
        }else if(t.end&&t.kind==="fan"){
          const a=Math.atan2(t.end.y-t.at.y,t.end.x-t.at.x);
          g.beginPath();g.moveTo(sx(t.at.x),sy(t.at.y));
          g.arc(sx(t.at.x),sy(t.at.y),t.r,a-Math.PI/3,a+Math.PI/3,false);
          g.closePath();g.strokePath();
        }else g.strokeCircle(sx(t.at.x),sy(t.at.y),t.r);
      }
      for(const x of s.rocks)if(x.cavernObstacle?.kind==="orbit"){
        const h=Math.max(0,x.cavernObstacle.hp/94);
        g.fillStyle(0x9d61ff,.72);g.fillCircle(sx(x.x),sy(x.y),x.r);
        g.lineStyle(2,0xf3ceff,.97);g.strokeCircle(sx(x.x),sy(x.y),x.r);
        g.lineStyle(3,0xe9d8ff,.9);
        g.lineBetween(sx(x.x-x.r),sy(x.y-x.r-6),sx(x.x-x.r+2*x.r*h),sy(x.y-x.r-6));
      }
      for(const z of s.zones)if(z.kind==="cavernPhantomSpear"&&z.shape){
        const a=z.shape.angle,d=z.shape.length*.5;
        beam({x:z.x-Math.cos(a)*d,y:z.y-Math.sin(a)*d},
             {x:z.x+Math.cos(a)*d,y:z.y+Math.sin(a)*d},z.r*2,z.delay>0?.34:.86);
      }
      for(const e of s.enemies)if(e.hp>0){
        const twin=e.cavernTwin;
        if(twin?.leader){
          const p=s.enemies.find(x=>x.id===twin.partner&&x.hp>0);
          if(p&&twinLinkVisible(s,e,p))beam(e,p,twin.beam?31:twin.tell?.kind==="beam"?10:2,twin.beam?.9:twin.tell?.kind==="beam"?.58:.34);
        }
        if(twin?.phase==="solo"){
          const tint=e.kind==="narlie"?0x87ebff:0xf9b1ee;
          g.lineStyle(2,tint,.68+.22*Math.sin(s.time*7));
          g.strokeCircle(sx(e.x),sy(e.y),e.r+9);
          this.label("决意",e.x-12,e.y+e.r+9,e.kind==="narlie"?"#a8efff":"#ffbee9",12);
        }
        if(twin?.tell?.kind==="leap"||twin?.tell?.kind==="bind"){
          const pt=twin.tell.point;g.lineStyle(3,0xf7aee7,.8);g.strokeCircle(sx(pt.x),sy(pt.y),twin.tell.kind==="leap"?114:81);
        }
        const q=e.cavernQueen;
        if(q&&(q.tell>0||q.active>0)){
          if(q.attack==="ray"||q.attack==="orbit"){
            const paths=q.attack==="ray"?prismPath(s,q.origin,q.direction,q.phase?3:2):queenOrbit(s,e,q);
            for(const x of paths)beam(x.a,x.b,q.active>0?22:5,q.active>0?.86:.47);
          }else{
            const pts=q.attack==="create"?q.points:s.rocks.filter(r=>q.targets.includes(r.crystalId??r.cavernObstacle?.id??-1));
            g.lineStyle(3,0xf6a5ff,.86);for(const x of pts){
              const radius=q.attack==="create"?23:86;
              g.lineStyle(3,0xf6a5ff,.86).strokeCircle(sx(x.x),sy(x.y),radius);
              if(s.layout06)paintMark06(g,sx(x.x),sy(x.y),radius,"frost",q.tell,s.time);
            }
          }
        }
      }
    }
    const ownedCrossBodies=castleSeriesState(s)||cavernMultiRoute(s)||gardenMultiRoute(s);
    const artReady=(id:string)=>this.textures.exists("builtin:"+id);
    const v04EnemyArt=v04BossArtEnabled();
    const lifecycle=v04EnemyArt&&s.chapterTerrain04;
    if(lifecycle)for(const r of retiredBossBodies04(s)){
      const key=washedBossPoseTexture04(this.textures,r.pose,this.game.canvas.ownerDocument);
      if(key)this.sprite(key,r.p,r.pose.size,0,r.alpha,undefined,undefined,r.pose.flip,r.pose.foot)?.setDepth(1.72);
    }
    const authoredFoot={aspect:1.5,originY:242/256};
    for (const e of s.enemies) {
      if (castle) paintCastleEnemyOutline(g, e, sx(e.x), sy(e.y), castle);
      const fleeing =
        e.kind === "mimic" &&
        !e.behavior?.awakened &&
        e.behavior?.escapeRemaining !== undefined;
      const bob =
        Math.sin(
          s.time * (fleeing ? 24 : e.kind === "runner" ? 12 : 5) + e.id,
        ) * (fleeing ? 0.1 : 0.04);
      const newEnemy = "forest.enemy." + e.kind;
      const late=e.castleLate;
      const castleArt=usesCastleBossWorld(s)&&(e.kind==="eina"||e.kind==="shion"||late)?"castle.enemy."+e.kind+
        (late?.kind==="selena"?(late.finale==="chant"?".finale":late.phase===2?".pursuit":""):""):undefined;
      const gardenArt=hasGardenContext(s,e.id)&&["mimi","pudding","nicole","aili"].includes(e.kind)?"garden.enemy."+e.kind:undefined;
      const cavernArt=hasCavernBossContext(s,e.id)&&["titan","alice","narlie","noya","crystalQueen"].includes(e.kind)
        ? "cavern.enemy."+e.kind+(e.cavernBoss?.shield?.broken?".broken":
         e.cavernQueen?.phase===1&&this.textures.exists("builtin:cavern.enemy.crystalQueen.kaleidoscope")?".kaleidoscope":"")
        : undefined;
      const twinKind = e.kind==="narlie"||e.kind==="noya" ? e.kind : undefined;
      const twinArtId=twinKind?V04_TWIN_ART_IDS[twinKind==="narlie"?0:1]:undefined;
      const twin=!!(e.hp>0&&s.chapterTerrain04&&twinKind&&e.cavernTwin&&cavernArt&&twinArtId&&v04TwinArtEnabled()&&artReady(twinArtId));
      if(twin&&twinKind&&twinArtId){
        const event=twinRelease04(s,e.id), age=event?s.time-event.at:Infinity;
        const pose=v04TwinPose(twinKind,e,{branch04:true,fallbackFlip:s.player.x<e.x,
          executed:event&&age>=0&&age<.36?{owner:event.owner,kind:event.kind,remaining:.36-age,directionX:event.direction.x}:undefined});
        if(pose){
          const frame=v04TwinFrame(twinKind,pose,age);
          const yOffset=e.r*.56,size=e.r*2.7;
          const drawn=this.sprite(twinArtId,{x:e.x,y:e.y+yOffset},size,0,e.hit>0?.55:1,undefined,frame,pose.flip,authoredFoot);
          if(drawn&&lifecycle)rememberBossPose04(s,e,{id:twinArtId,frame,flip:pose.flip,size,yOffset,foot:authoredFoot});
        }
      }
      const standardBossArt=(ownedCrossBodies&&e.bossOrdinal!==undefined&&e.bossOrdinal>=5?cross25BodyArt(s,e,artReady):
        castleArt&&artReady(castleArt)?castleArt:gardenArt&&artReady(gardenArt)?gardenArt:
        cavernArt&&artReady(cavernArt)?cavernArt:s.ruleset==="forest-sample-v1"&&artReady(newEnemy)?newEnemy:undefined);
      const bossAction=!twin?v04BossAction(s,e,standardBossArt,v04EnemyArt,artReady):undefined;
      const pose05=bossPose05(s,e,artReady);
      const newBoss=pose05??bossAction??v04BossNeutral(s,e,standardBossArt,v04EnemyArt,artReady);
      if(!twin&&newBoss){
        const yOffset=e.r*(newBoss.floating?.33:.56),size=e.r*2.7;
        const alpha=(e.hit>0?.55:1)*(lifecycle?.82+.18*arrivalBodyProgress04(s,e):1);
        const drawn=this.sprite(newBoss.id,{x:e.x,y:e.y+yOffset},size,0,alpha,
          e.hit>0?0xffffff:e.freeze>0?0x91dafa:e.burn>0?0xffb888:undefined,pose05?.frame,pose05?.flip??bossAction?.flip,authoredFoot);
        if(drawn&&lifecycle)rememberBossPose04(s,e,{id:newBoss.id,frame:pose05?2:undefined,flip:drawn.flipX,size,yOffset,foot:authoredFoot});
      }
      const ordinary=twin||newBoss||s.layout06?undefined:v04OrdinaryEnemy(s,e,v04EnemyArt,artReady);
      if(!twin&&!newBoss) this.sprite(
        ordinary?.id??(s.layout06&&artReady("enemy."+e.kind)?undefined:standardBossArt)??(e.kind==="mimic"&&!e.behavior?.awakened?"enemy.mimicDormant":"enemy."+e.kind),
        ordinary?{x:e.x,y:e.y+e.r*(ordinary.floating?.33:.56)}:e,
        e.r * 2.7 * (1 + bob),
        fleeing
          ? Math.sin(s.time * 28 + e.id) * 0.12
          : e.kind === "crab"
            ? (e.behavior?.facing || 0) - Math.PI / 2
            : e.charge
              ? Math.sin(s.time * 35) * 0.06
              : 0,
        e.hit > 0 ? 0.55 : 1,
        e.hit > 0
          ? 0xffffff
          : e.freeze > 0
            ? 0x91dafa
            : e.burn > 0
              ? 0xffb888
              : undefined,
        undefined,undefined,ordinary?{aspect:1.5,originY:242/256}:undefined,
      );
      if (e.freeze > 0 || e.burn > 0 || e.slow > 0) {
        g.lineStyle(
          2,
          e.freeze > 0 ? 0x9eeaff : e.burn > 0 ? 0xffa36f : 0xbcc6ff,
          0.75,
        );
        g.strokeCircle(sx(e.x), sy(e.y), e.r + 2);
      }
      if (e.kind === "mimic" && !e.behavior?.awakened) {
        g.fillStyle(0xeb8ca7, 0.9);
        g.fillCircle(sx(e.x) + e.r + 12, sy(e.y) - e.r - 8, 3);
        if (fleeing) {
          g.lineStyle(2, 0xffc772, 0.9);
          g.strokeCircle(sx(e.x), sy(e.y), e.r + 7 + bob * 14);
        }
      }
      if (e.behavior) {
        const b = e.behavior;
        if (b.target && b.warning > 0) {
          if(s.layout06)paintMark06(g,sx(b.target.x),sy(b.target.y),e.kind==="ghost"?40:175,e.kind==="ghost"?"veil":"frost",b.warning,s.time);
          g.lineStyle(3, 0xff8da5, 0.85);
          g.strokeCircle(
            sx(b.target.x),
            sy(b.target.y),
            e.kind === "ghost" ? 40 : 175,
          );
        }
        if (b.shield > 0 || b.reflecting > 0) {
          g.lineStyle(3, b.shield > 0 ? 0x86dfff : 0xe492ff, 0.9);
          if(s.layout06)paintMark06(g,sx(e.x),sy(e.y),e.r+8,b.shield>0?"mirror":"veil",.45,s.time);
          else g.strokeCircle(sx(e.x), sy(e.y), e.r + 8);
        }
        if (e.kind === "crab") {
          g.lineStyle(5, 0xffc474, 0.9);
          g.beginPath();
          g.arc(
            sx(e.x),
            sy(e.y),
            e.r + 8,
            b.facing - Math.PI / 3,
            b.facing + Math.PI / 3,
          );
          g.strokePath();
        }
      }
      if (e.elite) {
        g.lineStyle(2, 0xffd285, 0.85);
        g.strokeCircle(sx(e.x), sy(e.y), e.r + 5);
      }
      if (e.charge) {
        g.lineStyle(3, 0xff8e7c, 0.7);
        g.lineBetween(
          sx(e.x),
          sy(e.y),
          sx(e.x + e.charge.x * 220),
          sy(e.y + e.charge.y * 220),
        );
      }
      if (e.hp < e.maxHp && !ENEMIES[e.kind].boss) {
        g.fillStyle(0x0a2025, 0.8);
        g.fillRect(sx(e.x) - 18, sy(e.y) - e.r - 14, 36, 4);
        g.fillStyle(e.elite ? 0xf2c37c : 0xa4d9b0);
        g.fillRect(
          sx(e.x) - 18,
          sy(e.y) - e.r - 14,
          36 * Math.max(0, e.hp / e.maxHp),
          4,
        );
      }
    }
    if (p.shield > 0) {
      this.sprite(
        assetPack.assets["skill.ward"] ? "skill.ward" : "effect.ward",
        p,
        94,
        s.time * 0.08,
        0.23,
      );
      g.lineStyle(2, 0xa3e4ef, 0.6);
      g.strokeCircle(W / 2, H / 2, 43 + Math.sin(s.time * 3) * 2);
    }
    if (p.dash > 0) {
      g.lineStyle(14, 0xa7ead6, 0.3);
      g.lineBetween(W / 2, H / 2, W / 2 - p.dx * 60, H / 2 - p.dy * 60);
    }
    const actor = this.characterAnimation;
    const actionId = animationId(s.character, actor.action);
    const rootId = "player." + s.character;
    const hasAction =
      (assetPack.assets[actionId] &&
        this.textures.exists("custom:" + actionId)) ||
      this.textures.exists("builtin:" + actionId);
    const sample = forestCombat(s);
    const sampleId = "forest.player." + s.character;
    const sampleArt = sample && this.textures.exists("builtin:" + sampleId);
    let phase = "", facing = actor.facing < 0;
    if(sampleArt&&sample.character===FOREST_LUNA_ID&&s.phase==="playing"&&actor.action!=="hurt"&&actor.action!=="dash"){
      const luna=sample.luna!,release=w.lunaRelease;
      const active=release&&s.time-release.at<.16;
      if(active)phase="release";
      else if(luna.q||luna.r)phase="prepare";
      const angle=active?release.angle:luna.q?.angle??(luna.r ? Math.atan2(luna.r.center.y-p.y,luna.r.center.x-p.x) : undefined);
      if(angle!==undefined&&Math.abs(Math.cos(angle))>.005)facing=Math.cos(angle)<0;
      if(phase&&!this.textures.exists("builtin:"+sampleId+"."+phase))phase="";
    } else if(sampleArt&&sample.character===FOREST_MEILU_ID&&s.phase==="playing"&&actor.action!=="hurt"&&actor.action!=="dash"){
      const q=sample.meilu!,cue=w.meiluCue;
      if(cue&&s.time-cue.at<.17) phase=cue.kind==="ward"?"prepare":cue.kind==="bloom"?"bloom":"release";
      else if(q.qUntil>s.time||q.rUntil>s.time)phase="prepare";
      if(phase&&!this.textures.exists("builtin:"+sampleId+"."+phase))phase="";
    } else if(sampleArt&&sample.character===FOREST_FEIYE_ID&&s.phase==="playing"&&actor.action!=="hurt"&&actor.action!=="dash"){
      const cue=w.feiyeCue;
      if(cue&&s.time-cue.at<.17){
        phase=cue.kind==="cast"?"prepare":"release";
        if(cue.angle!==undefined&&Math.abs(Math.cos(cue.angle))>.005)facing=Math.cos(cue.angle)<0;
      }
      if(phase&&!this.textures.exists("builtin:"+sampleId+"."+phase))phase="";
    } else if (sampleArt && s.phase === "playing" && actor.action !== "hurt" && actor.action !== "dash") {
      const ranger = sample.character === "ranger";
      for (let i = w.effects.length - 1, limit = Math.max(0, w.effects.length - 32); i >= limit; --i) {
        const e = w.effects[i];
        if (e.life <= 0 || e.maxLife - e.life >= .115) continue;
        if (ranger ? e.kind !== "liefVolley" && e.kind !== "liefArrows" : e.kind !== "forestCleave" && e.kind !== "eirinStorm") continue;
        phase = "release";
        const angle = forestShape(e)?.angle;
        if (angle !== undefined && Math.abs(Math.cos(angle)) > .005) facing = Math.cos(angle) < 0;
        break;
      }
      if (!phase && (ranger ? sample.volleyAt > s.time : sample.heavyRank > 0)) phase = "prepare";
      if (phase && !this.textures.exists("builtin:" + sampleId + "." + phase)) phase = "";
    }
    const motionId = forestMotionId(s.character,actor.action);
    const motion = sampleArt && !phase && FOREST_MOTION_SHEETS[motionId] &&
      this.textures.exists("builtin:" + motionId) ? FOREST_MOTION_SHEETS[motionId] : undefined;
    const id = sampleArt ? (phase ? sampleId + "." + phase : motion ? motionId : sampleId) : assetPack.assets[rootId]
      ? rootId
      : hasAction
        ? actionId
        : rootId;
    const custom = assetPack.assets[id];
    const frames = motion?.frames ?? (custom ? custom.frames || 1 : id === actionId ? 8 : 1);
    const frame = actor.frame(
      frames,
      custom?.fps || CHARACTER_ACTIONS[actor.action].fps,
    );
    const ward=w.meiluCue;
    const authoredArt=heroPose05(s,actor.action,phase,artReady)??liveV04PlayerFrame(s,actor.action,phase,v04PlayerArtEnabled(),key=>this.textures.exists("builtin:"+key),
      ward?.kind==="ward"&&s.time>=ward.at&&s.time-ward.at<.17)
      ??(!phase&&s.phase==="playing"?rangerWalkFrame04(this.rangerGait04,actor.action,s.character,!!s.chapterTerrain04,
        key=>this.textures.exists("builtin:"+key),undefined,true):undefined);
    const neutralArt=authoredArt?.id;
    this.sprite(
      neutralArt ?? id,
      p,
      id === actionId&&!neutralArt ? 96 : 80,
      0,
      chapterPlayerAlpha(s.phase==="playing"&&p.invincible>0,s.time,
        this.activeChapterDisplay?.flash),
      undefined,
      authoredArt?.frame ?? frame,
      facing,
      neutralArt ? {aspect:1.5,originY:242/256} : undefined,
    );
    this.game.canvas.dataset.forestKeyPose = phase;
    this.game.canvas.dataset.characterAction = actor.action;
    this.game.canvas.dataset.characterFrame = String(authoredArt?.frame ?? frame);
    this.game.canvas.dataset.characterTexture = neutralArt ?? id;
    if (s.phase === "reviving") {
      const radius = 35 + ensureRevival(s).elapsed * 160;
      g.lineStyle(4, 0xffe3a6, 0.85);
      g.strokeCircle(W / 2, H / 2, radius);
    }
    for (const key of ["orbit", "drone"] as const) {
      if (!p.weapons[key]) continue;
      const count =
        key === "orbit"
          ? 2 +
            (p.upgrades.satellite || 0) +
            ((p.weapons.orbit || 0) >= 3 ? 2 : 0)
          : 2 + (p.upgrades.swarm || 0);
      for (let i = 0; i < count; i++) {
        const a =
            s.time * (key === "orbit" ? 2 : 1) + (i * Math.PI * 2) / count,
          r = key === "orbit" ? 95 + (p.upgrades.satellite || 0) * 12 : 50;
        this.sprite(
          "weapon." + key,
          { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r },
          key === "orbit" ? 27 : 24,
          a,
        );
      }
    }
    for (const b of s.bullets) {
      if(isFeiyeOrb(s,b))continue; // Uses its own painted flame, not the old mage texture.
      const id = b.enemy
        ? "enemy"
        : b.kind === "fragment"
          ? "bow"
          : b.kind === "lance"
            ? "lance"
            : b.kind;
      const legacyId = "projectile." + id;
      const art = b.enemy ? "hostile" : weaponEffect(b.kind);
      const evolved =
        !b.enemy && (p.weapons[b.source as keyof typeof p.weapons] || 0) >= 3;
      // Old workshop projectile overrides retain priority; the outline stays independent.
      if (
        !assetPack.assets[legacyId] &&
        this.effectSprite(
          art,
          b,
          (b.r * 4 + 18) * (evolved ? 1.15 : 1),
          b.r * 2 + 10,
          Math.atan2(b.vy, b.vx),
          b.enemy ? 0.95 : 0.9,
          undefined,
          b.enemy ? 11.5 : 5,
          true,
        )
      )
        continue;
      this.sprite(
        legacyId,
        b,
        b.r * 3 + 5,
        Math.atan2(b.vy, b.vx) +
          (this.textures.exists("builtin:projectile." + id) &&
          !assetPack.assets["projectile." + id]
            ? 0
            : Math.PI / 2),
        b.enemy ? 1 : 0.75,
        !b.enemy
          ? 0xdbffff
          : b.enemy && !assetPack.assets["projectile.enemy"]
            ? b.status
              ? 0xff6633
              : 0xff6677
            : undefined,
      );
    }
    paintBattleEffects(
      s,
      w.effects,
      this.feedback.pulses,
      this.effectSprite,
      ensureRevival(s).elapsed,
      display,
    );
    this.game.canvas.dataset.effectSprites = String(this.fxUsed);
    this.game.canvas.dataset.effectBudget = String(this.fxLimit);
    const danger = this.danger;
    danger.clear();
    if(s.chapterTerrain04){
      for(const enemy of s.enemies) {
        const trace=twinLanceTrace04(s,enemy);
        if(trace)drawTwinLance04(danger,trace,p=>({x:sx(p.x),y:sy(p.y)}));
      }
    }
    this.friendly.clear();
    const opacity=display?.ownOpacity??1;
    this.chapterOwnVfx?.clear();
    const own=opacity!==1&&this.chapterOwnVfx?this.chapterOwnVfx.setAlpha(opacity):this.friendly;
    paintForestPlayerVfx(own, s, w.effects, sx, sy, this.settings.quality, {width:W,height:H});
    if(s.chapterTerrain04&&v04SkillVfxEnabled()){
      const project=(p:{x:number;y:number})=>({x:sx(p.x),y:sy(p.y)});
      paintAuthoredSkillVfx04(own,s,w.effects,project,{width:W,height:H},this.settings.quality==="high"?7:4);
      paintCavern05(danger,s,project,{width:W,height:H});
      paintHostedCombatVfx04(danger,s,w.effects,project,{width:W,height:H},this.settings.quality==="high"?6:3);
      paintHostilePrisms04(danger,s.bullets,project,{width:W,height:H});
    }
    this.forestWeaponsLayer.clear();
    if(display)this.forestWeaponsLayer.setAlpha(opacity);
    if (forestCombat(s) && s.journey?.growth?.universalRuntime) {
      this.forestWeaponsLayer.setPosition(sx(0), sy(0));
      paintForestUniversals(s, this.forestWeaponsLayer, (v,r) =>
        sx(v.x) >= -r && sy(v.y) >= -r && sx(v.x) <= this.viewWidth + r && sy(v.y) <= this.viewHeight + r);
    }
    if (forestCombat(s) && !this.paused) {
      const numbers = w.forestNumbers();
      if(lunaState(s))paintLunaCharge(this.friendly,s,numbers,sx,sy,this.touch?.lunaPreview(s,numbers),this.settings.quality==="high");
      const preview = this.forestCast.preview(s, this.pointerAim(), numbers) ?? this.touch?.preview(s, numbers);
      if (preview) {
        const g = this.friendly, x = sx(preview.origin.x), y = sy(preview.origin.y),
          tx = sx(preview.target.x), ty = sy(preview.target.y), r = preview.radius,
          a = Math.atan2(ty - y, tx - x);
        g.lineStyle(2.4, 0xfff1ad, 0.98);
        g.fillStyle(0x9df4ea, 0.12);
        if(preview.shape==="beam") {
          paintLunaStrip(g,x,y,a,preview.radius,preview.width??0,0xcfc4ff,.93,.055);
        } else if (preview.shape === "fan") {
          const h = preview.halfAngle ?? Math.PI / 6;
          g.beginPath();
          g.moveTo(x, y);
          g.arc(x, y, r, a - h, a + h, false);
          g.closePath();
          g.fillPath();
          g.strokePath();
        } else if (preview.shape === "circle") {
          g.fillCircle(tx, ty, r);
          g.strokeCircle(tx, ty, r);
        } else {
          g.lineBetween(x, y, tx, ty);
          g.lineBetween(tx, ty, tx - 13 * Math.cos(a - 0.5), ty - 13 * Math.sin(a - 0.5));
          g.lineBetween(tx, ty, tx - 13 * Math.cos(a + 0.5), ty - 13 * Math.sin(a + 0.5));
        }
      }
    }
    for (const z of s.zones)
      if (!z.enemy) {
        own.lineStyle(2, 0x123b60, 0.5);
        own.strokeCircle(sx(z.x), sy(z.y), z.r);
        own.lineStyle(1.2, 0xb7efff, 0.65);
        own.strokeCircle(sx(z.x), sy(z.y), z.r);
      }
    for (const effect of w.effects)
      if (
        !effect.text &&
        ["slash", "orbit", "fire", "ice", "ward", "bloom", "storm"].includes(
          effect.kind,
        )
      ) {
        const alpha = effect.life / effect.maxLife;
        own.lineStyle(2, 0x123b60, alpha * 0.25);
        own.strokeCircle(sx(effect.x), sy(effect.y), effect.r);
        own.lineStyle(1, 0xc6f8ff, alpha * 0.4);
        own.strokeCircle(sx(effect.x), sy(effect.y), effect.r);
      }
    for (const b of s.bullets)
      if (!b.enemy) {
        const x = sx(b.x), y = sy(b.y);
        if(isFeiyeOrb(s,b)) {
          paintFeiyeOrb(this.friendly,b,x,y,this.settings.quality==="high");
          continue;
        }
        const speed = Math.max(1, Math.hypot(b.vx, b.vy));
        this.friendly.lineStyle(5, 0x123b60, 1);
        this.friendly.lineBetween(
          x,
          y,
          x - (b.vx / speed) * 14,
          y - (b.vy / speed) * 14,
        );
        this.friendly.lineStyle(2.5, 0x50e9ff, 1);
        this.friendly.lineBetween(
          x,
          y,
          x - (b.vx / speed) * 14,
          y - (b.vy / speed) * 14,
        );
        // Independent cyan core and dark tail remain readable with custom artwork.
        // Keep the painted projectile silhouette visible instead of covering it with a ring.
        this.friendly.fillStyle(0xf1ffff, 0.85);
        this.friendly.fillCircle(x, y, Math.max(1.5, b.r * 0.4));
      }

    if (!forestCombat(s) && this.touch?.enabled && this.touch.state.target) {
      const point = clampAim(p, this.touch.state.target),
        x = sx(point.x),
        y = sy(point.y);
      this.friendly.lineStyle(3, 0x123b60, 0.95);
      this.friendly.strokeCircle(x, y, 14);
      this.friendly.lineStyle(1.5, 0xffeab3, 1);
      this.friendly.strokeCircle(x, y, 12);
      this.friendly.lineBetween(x - 19, y, x + 19, y);
      this.friendly.lineBetween(x, y - 19, x, y + 19);
    }

    // Canvas fills each stage as one nonzero path: overlapping hazards must
    // not accumulate opacity and conceal the player or the remaining gaps.
    for (const warning of [true, false]) {
      danger.fillStyle(0xff4020, warning ? 0.035 : 0.1);
      danger.beginPath();
      for (const z of s.zones)
        if (z.enemy && z.delay > 0 === warning) {
          const x = sx(z.x),
            y = sy(z.y);
          this.zonePath(danger, z, x, y);
        }
      danger.fillPath();
    }
    for (const z of s.zones)
      if (z.enemy) {
        const x = sx(z.x),
          y = sy(z.y);

        danger.lineStyle(s.layout06?3.6:6, 0x351426, 0.95);
        danger.beginPath();
        this.zonePath(danger, z, x, y);
        danger.strokePath();
        danger.lineStyle(s.layout06?1.8:3, z.delay > 0 ? 0xffb32c : 0xff4828, 1);
        danger.beginPath();
        this.zonePath(danger, z, x, y);
        danger.strokePath();
        if (z.shape && (z.shape.vx || z.shape.vy)) {
          danger.lineStyle(2, 0xffe7a5, 0.8);
          danger.lineBetween(x, y, x + z.shape.vx * 0.6, y + z.shape.vy * 0.6);
        }
        if(s.layout06){
          const motif=motif06(z);
          if(z.shape?.kind==="bar")paintLane06(danger,z,x,y,s.time);
          if(motif)paintMark06(danger,x,y,z.r,motif,z.delay,s.time,z.life);
        }else if (z.delay > 0 && !z.shape) {
          danger.lineStyle(2, 0xfff1bc, 0.9);
          danger.strokeCircle(x, y, z.r * Math.max(0.06, 1 - z.delay / 1.6));
        }
      }
    paintForestBossReadability(danger, s, sx, sy, W, H, w.effects);
    for (const b of s.bullets)
      if (b.enemy) {
        if (s.ruleset === "forest-sample-v1") paintTinaFlight(danger, b, sx, sy, s.time, W, H);
        const x = sx(b.x),
          y = sy(b.y),
          r = Math.max(3, b.r);
        if (b.motion && b.motion.wait > 0) {
          const speed = Math.max(1, Math.hypot(b.vx, b.vy));
          danger.lineStyle(3, 0xffbd58, 0.85);
          danger.strokeCircle(x, y, r + 5);
          danger.lineBetween(
            x,
            y,
            x + (b.vx / speed) * 65,
            y + (b.vy / speed) * 65,
          );
          continue;
        }
        if (b.motion && b.motion.track > 0) {
          danger.lineStyle(2, 0xffeeb0, 1);
          danger.strokeRect(x - r - 3, y - r - 3, (r + 3) * 2, (r + 3) * 2);
        }
        if(s.layout06){
          const length=Math.max(1,Math.hypot(b.vx,b.vy)),dx=b.vx/length,dy=b.vy/length;
          const cold=b.source==="witch"||b.source==="narlie"||b.source==="crystalQueen"||b.source==="selena";
          const c=cold?0xff66c3:0xff6930;
          danger.fillStyle(c,.53).fillTriangle(x-dy*r,y+dx*r,x+dy*r,y-dx*r,x-dx*(r+14),y-dy*(r+14));
          danger.fillStyle(0x351426,.98).fillCircle(x,y,r+2);
          danger.fillStyle(c,1).fillCircle(x,y,r+.45);
          danger.fillStyle(0xffffcb,1).fillTriangle(x+dx*r,y+dy*r,x-dy*r*.65,y+dx*r*.65,x+dy*r*.65,y-dx*r*.65);
          if(display?.hostileContrast)paintChapterHostileCore(danger,b,x,y);
          continue;
        }
        danger.fillStyle(0x321122, 1);
        danger.fillCircle(x, y, r + 3);
        danger.fillStyle(0xff4820, 1);
        danger.fillCircle(x, y, r + 1);
        danger.fillStyle(0xfff4ad, 1);
        danger.fillCircle(x, y, Math.max(1.5, r * 0.45));
        danger.lineStyle(2, 0xffab38, 1);
        const speed = Math.max(1, Math.hypot(b.vx, b.vy));
        danger.lineBetween(
          x - (b.vx / speed) * (r + 3),
          y - (b.vy / speed) * (r + 3),
          x - (b.vx / speed) * (r + 7),
          y - (b.vy / speed) * (r + 7),
        );
        if(display?.hostileContrast)paintChapterHostileCore(danger,b,x,y);
      }
    for (const f of env.fields)
      if (f.kind === "eclipse") {
        danger.lineStyle(6, 0x351426, 1);
        danger.strokeCircle(sx(f.x), sy(f.y), f.r);
        danger.lineStyle(3, f.delay > 0 ? 0xffb32c : 0xff4828, 1);
        danger.strokeCircle(sx(f.x), sy(f.y), f.r);
      }
    danger.lineStyle(2, 0xffffe5, 0.85);
    danger.strokeCircle(sx(p.x), sy(p.y), 21);
    if(display?.hitPoint&&s.phase==="playing"&&p.hp>0)
      paintChapterProjectileHitPoint(danger,sx(p.x),sy(p.y));
    const limit = busy ? 25 : 90;
    for (const e of w.effects.slice(-limit)) {
      const a = e.life / e.maxLife;
      if (e.kind === "heal" && !this.textures.exists("builtin:vfx.heal"))
        this.sprite("effect.heal", e, 32, 0, a * 0.8);
      if (e.text) {
        if(display?.damageNumbers===false&&chapterDamageNumber(e.kind))continue;
        this.label(
          e.text,
          e.x,
          e.y - 22 - (1 - a) * 30,
          e.kind === "critical" || e.kind === "castleGold" ? "#ffd488" : "#eef7d5",
          e.kind === "critical" ? 18 : 12,
        );
        continue;
      }
      if(display?.particles===false&&chapterOptionalParticle(e.kind))continue;
      const art = transientEffect(e.kind);
      if (
        art &&
        (this.textures.exists("builtin:vfx." + art) ||
          this.textures.exists("custom:vfx." + art))
      )
        continue;
      g.lineStyle(
        3,
        e.kind === "hurt"
          ? 0xff8e83
          : e.kind === "fire"
            ? 0xffb383
            : e.kind === "ice"
              ? 0xa9dfff
              : 0xbcebd1,
        a * 0.35,
      );
      g.strokeCircle(sx(e.x), sy(e.y), e.r * (1 - a * 0.4));
    }
    // A minimal minimap always shows boundaries and living bosses.
    if (!this.battleView && W > 700) {
      const size = this.touch?.enabled && H < 500 ? 72 : 130,
        mx = W - size - 28,
        my = this.touch?.enabled && H < 500 ? 70 : 100;
      g.fillStyle(0x0b2028, 0.75);
      g.fillRoundedRect(mx, my, size, size, 12);
      g.lineStyle(1, 0x8eb49b, 0.25);
      g.strokeRoundedRect(mx, my, size, size, 12);
      g.fillStyle(0xb5efce);
      g.fillCircle(
        mx + 7 + (p.x / LIMITS.world) * (size - 14),
        my + 7 + (p.y / LIMITS.world) * (size - 14),
        3,
      );
      for (const e of s.enemies)
        if (ENEMIES[e.kind].boss) {
          g.fillStyle(0xffb289);
          g.fillCircle(
            mx + 7 + (e.x / LIMITS.world) * (size - 14),
            my + 7 + (e.y / LIMITS.world) * (size - 14),
            4,
          );
        }
    }
    for (let i = this.used; i < this.sprites.length; i++)
      this.sprites[i].setVisible(false);
    for (let i = this.textUsed; i < this.labels.length; i++)
      this.labels[i].setVisible(false);
    if (this.settings.shake && w.shake > 0 && !this.paused)
      this.cameras.main.shake(70, 0.002, false);
  }
}
