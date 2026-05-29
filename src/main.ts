import Phaser from "phaser";
import "./styles/game.css";

const WORLD = { width: 1280, height: 720 };
const STORAGE_KEY = "circuit-courier-best";

type MapKey = "fire" | "bee" | "future";
type PickupKind = "battery" | "star" | "shield";
type MapTheme = {
  key: MapKey;
  title: string;
  subtitle: string;
  startText: string;
  enemyLabel: string;
  hazardLabel: string;
  gateLabel: string;
  batteryLabel: string;
  starLabel: string;
  shieldLabel: string;
  rankPrefix: string;
  bg: number;
  gridA: number;
  gridB: number;
  accent: number;
  hot: number;
  cssHeat: string;
};

const MAPS: Record<MapKey, MapTheme> = {
  fire: {
    key: "fire",
    title: "Ember Run",
    subtitle: "Lava Gate Dispatch",
    startText: "FIRE RUN",
    enemyLabel: "FIREBALL",
    hazardLabel: "METEOR",
    gateLabel: "LAVA GATE",
    batteryLabel: "COOLANT",
    starLabel: "FLAME FLOWER",
    shieldLabel: "OBSIDIAN",
    rankPrefix: "Ember",
    bg: 0x14070a,
    gridA: 0xff4a1f,
    gridB: 0xffcf57,
    accent: 0xffcf57,
    hot: 0xff4a1f,
    cssHeat: "fire",
  },
  bee: {
    key: "bee",
    title: "Hive Dash",
    subtitle: "Garden Pollen Route",
    startText: "HIVE RUN",
    enemyLabel: "WASP",
    hazardLabel: "HORNET",
    gateLabel: "HONEYCOMB",
    batteryLabel: "FLOWER",
    starLabel: "POLLEN",
    shieldLabel: "LEAF SHIELD",
    rankPrefix: "Honey",
    bg: 0x0b1308,
    gridA: 0xffd84a,
    gridB: 0x5ec46d,
    accent: 0xffe66d,
    hot: 0x5ec46d,
    cssHeat: "bee",
  },
  future: {
    key: "future",
    title: "Orbit Courier",
    subtitle: "Astronaut Planet Run",
    startText: "ORBIT RUN",
    enemyLabel: "SHIP",
    hazardLabel: "UFO",
    gateLabel: "STARGATE",
    batteryLabel: "PLANET",
    starLabel: "RINGED PLANET",
    shieldLabel: "ENERGY SHIELD",
    rankPrefix: "Orbit",
    bg: 0x070b18,
    gridA: 0x76e7ff,
    gridB: 0xaa7cff,
    accent: 0x76e7ff,
    hot: 0xaa7cff,
    cssHeat: "future",
  },
};

type RunState = {
  score: number;
  styleScore: number;
  best: number;
  combo: number;
  maxCombo: number;
  comboTime: number;
  lives: number;
  dashReady: number;
  shield: boolean;
  delivered: number;
  dashDeliveries: number;
  clutchDeliveries: number;
  nearMisses: number;
  enemiesCleared: number;
  pickups: number;
  elapsed: number;
  playing: boolean;
  gameOver: boolean;
};

const hud = {
  score: document.querySelector<HTMLElement>("#score")!,
  combo: document.querySelector<HTMLElement>("#combo")!,
  best: document.querySelector<HTMLElement>("#best")!,
  dash: document.querySelector<HTMLElement>("#dash")!,
  heat: document.querySelector<HTMLElement>("#heat")!,
  mapTitle: document.querySelector<HTMLElement>("#map-title")!,
  mapSubtitle: document.querySelector<HTMLElement>("#map-subtitle")!,
  lives: document.querySelector<HTMLDivElement>("#lives")!,
  comboBar: document.querySelector<HTMLSpanElement>("#combo-bar")!,
  style: document.querySelector<HTMLElement>("#style")!,
  menu: document.querySelector<HTMLElement>("#menu")!,
  gameover: document.querySelector<HTMLElement>("#gameover")!,
  start: document.querySelector<HTMLButtonElement>("#start-button")!,
  restart: document.querySelector<HTMLButtonElement>("#restart-button")!,
  menuEyebrow: document.querySelector<HTMLElement>("#menu-eyebrow")!,
  menuTitle: document.querySelector<HTMLElement>("#menu-title")!,
  menuLead: document.querySelector<HTMLElement>("#menu-lead")!,
  mapButtons: Array.from(document.querySelectorAll<HTMLButtonElement>(".map-button")),
  rank: document.querySelector<HTMLElement>("#rank-title")!,
  summary: document.querySelector<HTMLElement>("#run-summary")!,
  medals: document.querySelector<HTMLElement>("#medals")!,
};

class TinySynth {
  private ctx?: AudioContext;
  private muted = false;

  start() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  blip(type: "pickup" | "dash" | "hit" | "gate" | "over" | "near" | "elite") {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const [freq, end, dur, wave] =
      type === "pickup"
        ? [740, 1080, 0.08, "triangle" as OscillatorType]
        : type === "dash"
          ? [180, 520, 0.12, "sawtooth" as OscillatorType]
          : type === "near"
            ? [980, 1320, 0.055, "triangle" as OscillatorType]
            : type === "elite"
              ? [220, 680, 0.18, "square" as OscillatorType]
          : type === "gate"
            ? [420, 920, 0.16, "square" as OscillatorType]
            : type === "over"
              ? [180, 70, 0.45, "sawtooth" as OscillatorType]
              : [110, 55, 0.22, "square" as OscillatorType];

    osc.type = wave;
    filter.type = "lowpass";
    filter.frequency.value = 1600;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(end, now + dur);
    gain.gain.setValueAtTime(type === "hit" ? 0.16 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
}

const synth = new TinySynth();

class GameScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Image;
  private gate!: Phaser.Physics.Arcade.Image;
  private drones!: Phaser.Physics.Arcade.Group;
  private mines!: Phaser.Physics.Arcade.Group;
  private pickups!: Phaser.Physics.Arcade.Group;
  private mapLayer?: Phaser.GameObjects.Container;
  private ambientLines: Phaser.GameObjects.Rectangle[] = [];
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<string, Phaser.Input.Keyboard.Key>;
  private dashKey!: Phaser.Input.Keyboard.Key;
  private shiftKey!: Phaser.Input.Keyboard.Key;
  private particles!: Phaser.GameObjects.Particles.ParticleEmitter;
  private trail!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bg!: Phaser.GameObjects.TileSprite;
  private run: RunState = this.freshRun();
  private playerSpeed = 285;
  private dashUntil = 0;
  private invulnerableUntil = 0;
  private spawnTimer = 0;
  private mineTimer = 0;
  private pickupTimer = 0;
  private pointerTarget?: Phaser.Math.Vector2;
  private lastPointerDown = 0;
  private lastMove = new Phaser.Math.Vector2(1, 0);
  private heatPulse = 0;
  private map: MapTheme = MAPS.fire;
  private pausedMidRun = false;

  constructor() {
    super("game");
  }

  preload() {
    this.load.image("courier-idle", "/assets/sprites/courier-idle.png");
    this.load.image("courier-run", "/assets/sprites/courier-run.png");
    this.load.image("courier-dash", "/assets/sprites/courier-dash.png");
    this.load.image("courier-stunned", "/assets/sprites/courier-stunned.png");
    this.load.image("drone", "/assets/sprites/drone.png");
    this.load.image("mine", "/assets/sprites/mine.png");
    this.load.image("gate", "/assets/sprites/gate.png");
    this.load.image("battery", "/assets/sprites/battery.png");
    this.load.image("star", "/assets/sprites/star.png");
    this.load.image("shield", "/assets/sprites/shield.png");
    for (const key of Object.keys(MAPS) as MapKey[]) {
      for (const slot of ["player", "enemy", "hazard", "gate", "battery", "star", "shield", "burst"]) {
        this.load.image(`${key}-${slot}`, `/assets/sprites/${key}-${slot}.png`);
      }
    }
  }

  create() {
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height);
    this.cameras.main.setBackgroundColor("#070a12");
    this.physics.world.setBounds(34, 34, WORLD.width - 68, WORLD.height - 68);

    this.buildWorld();
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys("W,A,S,D") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.dashKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.shiftKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.pointerTarget = new Phaser.Math.Vector2(pointer.worldX, pointer.worldY);
      if (this.run.playing && pointer.downTime - this.lastPointerDown < 280) {
        this.tryDash();
      }
      this.lastPointerDown = pointer.downTime;
    });
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (pointer.isDown) {
        this.pointerTarget = new Phaser.Math.Vector2(pointer.worldX, pointer.worldY);
      }
    });
    this.input.on("pointerup", () => {
      this.pointerTarget = undefined;
    });

    this.startRun(false);
    this.showStartMenu();

    hud.start.addEventListener("click", () => {
      synth.start();
      if (this.pausedMidRun) {
        this.resumeGame();
      } else {
        this.startRun(true);
      }
    });
    hud.restart.addEventListener("click", () => {
      synth.start();
      this.startRun(true);
    });
    window.addEventListener("keydown", (event) => {
      if (event.repeat || event.key.toLowerCase() !== "p") return;
      event.preventDefault();
      this.togglePause();
    });
    hud.mapButtons.forEach((button) => {
      button.addEventListener("click", () => {
        if (this.run.playing) return;
        this.selectMap(button.dataset.map as MapKey);
      });
    });
    this.selectMap("fire");
  }

  update(_: number, deltaMs: number) {
    const dt = deltaMs / 1000;
    this.bg.tilePositionX += dt * 18;
    this.bg.tilePositionY += dt * 8;

    if (!this.run.playing) return;

    this.run.elapsed += dt;
    this.run.comboTime = Math.max(0, this.run.comboTime - dt);
    if (this.run.comboTime <= 0 && this.run.combo > 1) {
      this.run.combo = 1;
    }

    if (Phaser.Input.Keyboard.JustDown(this.dashKey) || Phaser.Input.Keyboard.JustDown(this.shiftKey)) {
      this.tryDash();
    }

    this.movePlayer(dt);
    this.updateEnemies(dt);
    this.updateStyleChecks();
    this.updateSpawns(dt);
    this.updateIntensity(dt);
    this.updateHud();
  }

  private freshRun(): RunState {
    return {
      score: 0,
      styleScore: 0,
      best: Number(localStorage.getItem(STORAGE_KEY) || 0),
      combo: 1,
      maxCombo: 1,
      comboTime: 0,
      lives: 3,
      dashReady: 1,
      shield: false,
      delivered: 0,
      dashDeliveries: 0,
      clutchDeliveries: 0,
      nearMisses: 0,
      enemiesCleared: 0,
      pickups: 0,
      elapsed: 0,
      playing: false,
      gameOver: false,
    };
  }

  private selectMap(key: MapKey) {
    this.map = MAPS[key] ?? MAPS.fire;
    document.documentElement.dataset.map = this.map.cssHeat;
    hud.mapTitle.textContent = this.map.title;
    hud.mapSubtitle.textContent = this.map.subtitle;
    hud.mapButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.map === this.map.key);
    });
    this.redrawMap();
    if (this.player) {
      this.player.setTexture(this.tex("player"));
      this.gate.setTexture(this.tex("gate"));
      this.rebuildEmitters();
      this.placeGate();
    }
  }

  private tex(slot: "player" | "enemy" | "hazard" | "gate" | "battery" | "star" | "shield" | "burst") {
    return `${this.map.key}-${slot}`;
  }

  private redrawMap() {
    this.mapLayer?.destroy(true);
    this.ambientLines = [];
    this.cameras.main.setBackgroundColor(Phaser.Display.Color.IntegerToColor(this.map.bg).rgba);
    const layer = this.add.container(0, 0).setDepth(-10);
    layer.add(this.add.rectangle(WORLD.width / 2, WORLD.height / 2, WORLD.width, WORLD.height, this.map.bg));

    const grid = this.add.graphics();
    for (let x = 0; x <= WORLD.width; x += 64) {
      grid.lineStyle(x % 256 === 0 ? 2 : 1, this.map.gridA, x % 256 === 0 ? 0.2 : 0.075);
      grid.lineBetween(x, 0, x, WORLD.height);
    }
    for (let y = 0; y <= WORLD.height; y += 64) {
      grid.lineStyle(y % 256 === 0 ? 2 : 1, this.map.gridB, y % 256 === 0 ? 0.17 : 0.065);
      grid.lineBetween(0, y, WORLD.width, y);
    }
    layer.add(grid);

    this.bg = this.add.tileSprite(WORLD.width / 2, WORLD.height / 2, WORLD.width, WORLD.height, "__DEFAULT")
      .setAlpha(0.001);
    layer.add(this.bg);

    for (let i = 0; i < 18; i += 1) {
      const x = Phaser.Math.Between(40, WORLD.width - 40);
      const y = Phaser.Math.Between(70, WORLD.height - 50);
      const color = i % 2 ? this.map.gridA : this.map.gridB;
      const line = this.add.rectangle(x, y, Phaser.Math.Between(42, 170), 3, color, 0.12);
      if (this.map.key === "bee") {
        line.setAngle(i % 2 ? 30 : -30);
      }
      if (this.map.key === "fire") {
        line.setAngle(Phaser.Math.Between(-8, 8));
      }
      if (this.map.key === "future") {
        line.setAngle(i % 3 === 0 ? 90 : 0);
      }
      this.ambientLines.push(line);
      layer.add(line);
      this.tweens.add({
        targets: line,
        alpha: { from: 0.05, to: 0.24 },
        duration: Phaser.Math.Between(700, 1700),
        yoyo: true,
        repeat: -1,
      });
    }
    this.addMapDecor(layer);
    this.mapLayer = layer;
  }

  private addMapDecor(layer: Phaser.GameObjects.Container) {
    if (this.map.key === "fire") {
      for (let i = 0; i < 9; i += 1) {
        const river = this.add.rectangle(
          Phaser.Math.Between(60, WORLD.width - 60),
          Phaser.Math.Between(90, WORLD.height - 70),
          Phaser.Math.Between(160, 340),
          Phaser.Math.Between(8, 18),
          i % 2 ? 0xff4a1f : 0xffcf57,
          0.16,
        ).setAngle(Phaser.Math.Between(-24, 24));
        layer.add(river);
      }
      for (let i = 0; i < 42; i += 1) {
        const ember = this.add.circle(
          Phaser.Math.Between(20, WORLD.width - 20),
          Phaser.Math.Between(45, WORLD.height - 35),
          Phaser.Math.FloatBetween(1.5, 4),
          i % 2 ? 0xffcf57 : 0xff4a1f,
          Phaser.Math.FloatBetween(0.18, 0.36),
        );
        layer.add(ember);
        this.tweens.add({
          targets: ember,
          y: ember.y - Phaser.Math.Between(18, 44),
          alpha: 0,
          duration: Phaser.Math.Between(1400, 2800),
          repeat: -1,
          delay: Phaser.Math.Between(0, 1200),
        });
      }
      return;
    }

    if (this.map.key === "bee") {
      const honey = this.add.graphics();
      honey.lineStyle(2, 0xffe66d, 0.13);
      const size = 34;
      for (let y = 80; y < WORLD.height; y += 88) {
        for (let x = 60; x < WORLD.width; x += 116) {
          const ox = Math.floor(y / 88) % 2 ? 58 : 0;
          honey.strokePoints([
            new Phaser.Geom.Point(x + ox, y - size),
            new Phaser.Geom.Point(x + ox + size, y - size / 2),
            new Phaser.Geom.Point(x + ox + size, y + size / 2),
            new Phaser.Geom.Point(x + ox, y + size),
            new Phaser.Geom.Point(x + ox - size, y + size / 2),
            new Phaser.Geom.Point(x + ox - size, y - size / 2),
            new Phaser.Geom.Point(x + ox, y - size),
          ]);
        }
      }
      layer.add(honey);
      for (let i = 0; i < 18; i += 1) {
        const leaf = this.add.ellipse(
          Phaser.Math.Between(30, WORLD.width - 30),
          Phaser.Math.Between(60, WORLD.height - 40),
          Phaser.Math.Between(20, 54),
          Phaser.Math.Between(8, 18),
          0x5ec46d,
          0.12,
        ).setAngle(Phaser.Math.Between(-50, 50));
        layer.add(leaf);
      }
      return;
    }

    for (let i = 0; i < 95; i += 1) {
      const star = this.add.circle(
        Phaser.Math.Between(18, WORLD.width - 18),
        Phaser.Math.Between(42, WORLD.height - 28),
        Phaser.Math.FloatBetween(0.8, 2.4),
        i % 3 ? 0x76e7ff : 0xffffff,
        Phaser.Math.FloatBetween(0.16, 0.5),
      );
      layer.add(star);
      this.tweens.add({
        targets: star,
        alpha: { from: 0.08, to: 0.55 },
        duration: Phaser.Math.Between(900, 2200),
        yoyo: true,
        repeat: -1,
      });
    }
    const orbit = this.add.graphics();
    orbit.lineStyle(2, 0xaa7cff, 0.16);
    orbit.strokeEllipse(260, 180, 420, 120);
    orbit.strokeEllipse(1040, 520, 360, 110);
    orbit.strokeEllipse(780, 180, 240, 80);
    layer.add(orbit);
  }

  private rebuildEmitters() {
    this.particles?.destroy();
    this.trail?.destroy();
    this.particles = this.add.particles(0, 0, this.tex("burst"), {
      lifespan: 520,
      speed: { min: 70, max: 300 },
      scale: { start: 0.08, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [this.map.accent, 0xffea73, this.map.hot],
      emitting: false,
    });

    this.trail = this.add.particles(0, 0, this.tex("battery"), {
      lifespan: 260,
      speed: { min: 10, max: 42 },
      scale: { start: 0.045, end: 0 },
      alpha: { start: 0.42, end: 0 },
      tint: [this.map.accent, this.map.hot],
      follow: this.player,
    });
  }

  private buildWorld() {
    this.redrawMap();

    this.gate = this.physics.add.image(900, 320, this.tex("gate")).setScale(0.18);
    this.gate.body!.setCircle(86, 82, 90);
    this.gate.setDepth(2);
    this.addGlow(this.gate, 0x25e7ff);

    this.player = this.physics.add.image(190, 360, this.tex("player")).setScale(0.27);
    this.player.setCollideWorldBounds(true);
    this.player.body!.setCircle(82, 92, 112);
    this.player.setDrag(820);
    this.player.setDepth(5);

    this.drones = this.physics.add.group();
    this.mines = this.physics.add.group();
    this.pickups = this.physics.add.group();

    this.rebuildEmitters();

    this.physics.add.overlap(this.player, this.gate, () => this.collectGate());
    this.physics.add.overlap(this.player, this.drones, (_, obj) => this.takeHit(obj as Phaser.Physics.Arcade.Image));
    this.physics.add.overlap(this.player, this.mines, (_, obj) => this.takeHit(obj as Phaser.Physics.Arcade.Image));
    this.physics.add.overlap(this.player, this.pickups, (_, obj) => this.collectPickup(obj as Phaser.Physics.Arcade.Image));
  }

  private startRun(showHud: boolean) {
    this.run = this.freshRun();
    this.run.playing = true;
    this.pausedMidRun = false;
    hud.menu.classList.add("hidden");
    hud.gameover.classList.add("hidden");
    this.physics.resume();
    this.player.setTexture(this.tex("player"));
    this.player.setAlpha(1);
    this.player.setPosition(190, WORLD.height / 2);
    this.player.setVelocity(0, 0);
    this.drones.clear(true, true);
    this.mines.clear(true, true);
    this.pickups.clear(true, true);
    this.spawnTimer = 0.4;
    this.mineTimer = 4.2;
    this.pickupTimer = 5.5;
    this.invulnerableUntil = this.time.now + 1200;
    this.placeGate();
    this.flashText(this.map.startText, this.map.accent);
    this.updateHud();
    if (showHud) synth.blip("gate");
  }

  private pauseGame() {
    if (this.run.gameOver) return;
    this.run.playing = false;
    this.pausedMidRun = true;
    this.physics.pause();
    hud.menuEyebrow.textContent = "Run Paused";
    hud.menuTitle.textContent = "Hold the Route";
    hud.menuLead.textContent = "Resume the same run, keep your score, and stay alive. Map switching is locked during a paused run.";
    hud.start.textContent = "Resume Run";
    hud.mapButtons.forEach((button) => {
      button.disabled = true;
    });
    hud.menu.classList.remove("hidden");
  }

  private togglePause() {
    if (this.run.gameOver) return;
    if (this.run.playing) {
      this.pauseGame();
    } else if (this.pausedMidRun) {
      this.resumeGame();
    }
  }

  private resumeGame() {
    if (!this.pausedMidRun || this.run.gameOver) return;
    this.pausedMidRun = false;
    this.run.playing = true;
    hud.menu.classList.add("hidden");
    this.physics.resume();
    this.pointerTarget = undefined;
    this.flashText("RESUME", this.map.accent);
  }

  private showStartMenu() {
    this.run.playing = false;
    this.pausedMidRun = false;
    this.physics.pause();
    hud.menuEyebrow.textContent = "Premium Flash Arcade";
    hud.menuTitle.textContent = "Circuit Courier";
    hud.menuLead.textContent = "Chain neon deliveries, dash through danger, and keep your combo alive while sentry drones and rival couriers flood the grid.";
    hud.start.textContent = "Start Run";
    hud.mapButtons.forEach((button) => {
      button.disabled = false;
    });
    hud.menu.classList.remove("hidden");
  }

  private movePlayer(dt: number) {
    const move = new Phaser.Math.Vector2(0, 0);
    if (this.cursors.left.isDown || this.wasd.A.isDown) move.x -= 1;
    if (this.cursors.right.isDown || this.wasd.D.isDown) move.x += 1;
    if (this.cursors.up.isDown || this.wasd.W.isDown) move.y -= 1;
    if (this.cursors.down.isDown || this.wasd.S.isDown) move.y += 1;

    if (this.pointerTarget && move.lengthSq() === 0) {
      move.copy(this.pointerTarget).subtract(new Phaser.Math.Vector2(this.player.x, this.player.y));
      if (move.length() < 12) move.set(0, 0);
    }

    if (move.lengthSq() > 0) {
      move.normalize();
      this.lastMove.copy(move);
    }

    const isDashing = this.time.now < this.dashUntil;
    const speed = isDashing ? 720 : this.playerSpeed;
    this.player.setVelocity(move.x * speed, move.y * speed);

    this.run.dashReady = Phaser.Math.Clamp((this.time.now - (this.dashUntil - 180)) / 1000, 0, 1);
    this.player.setTexture(this.tex("player"));
    this.player.setFlipX(this.lastMove.x < -0.15);
    this.player.setRotation(Phaser.Math.Linear(this.player.rotation, isDashing ? this.lastMove.x * 0.2 : this.lastMove.x * 0.08, dt * 9));
    this.keepPlayerReadable();
  }

  private keepPlayerReadable() {
    const margin = 74;
    const nextX = Phaser.Math.Clamp(this.player.x, margin, WORLD.width - margin);
    const nextY = Phaser.Math.Clamp(this.player.y, margin, WORLD.height - margin);
    const changedX = nextX !== this.player.x;
    const changedY = nextY !== this.player.y;
    if (changedX || changedY) {
      this.player.setPosition(nextX, nextY);
      this.player.setVelocity(
        changedX ? 0 : this.player.body!.velocity.x,
        changedY ? 0 : this.player.body!.velocity.y,
      );
    }
  }

  private tryDash() {
    if (this.time.now < this.dashUntil + 820 || this.run.dashReady < 0.95) return;
    this.dashUntil = this.time.now + 180;
    this.invulnerableUntil = this.time.now + 260;
    this.cameras.main.shake(90, 0.004);
    this.particles.emitParticleAt(this.player.x, this.player.y, 24);
    this.clearDashWave();
    synth.blip("dash");
  }

  private clearDashWave() {
    const victims: Phaser.Physics.Arcade.Image[] = [];
    const collect = (group: Phaser.Physics.Arcade.Group, radius: number) => {
      group.children.each((child) => {
        const obj = child as Phaser.Physics.Arcade.Image;
        if (obj.active && Phaser.Math.Distance.Between(this.player.x, this.player.y, obj.x, obj.y) < radius) {
          victims.push(obj);
        }
        return true;
      });
    };
    collect(this.drones, 155);
    collect(this.mines, 130);
    if (victims.length === 0) return;

    const ring = this.add.circle(this.player.x, this.player.y, 42, 0x25e7ff, 0.18)
      .setStrokeStyle(4, this.map.accent, 0.9)
      .setDepth(12);
    this.tweens.add({
      targets: ring,
      radius: 180,
      alpha: 0,
      duration: 240,
      ease: "Cubic.Out",
      onComplete: () => ring.destroy(),
    });

    victims.forEach((obj, index) => {
      const bonus = 80 + index * 20;
      this.run.score += bonus;
      this.run.styleScore += bonus;
      this.run.enemiesCleared += 1;
      this.particles.emitParticleAt(obj.x, obj.y, 20);
      this.popScore(obj.x, obj.y - 20, `${this.map.hot === 0x5ec46d ? "STING" : "SHOCK"} +${bonus}`);
      obj.disableBody(true, true);
    });
    this.hitStop(70, 0.28);
    synth.blip("elite");
  }

  private updateEnemies(dt: number) {
    const danger = this.danger();
    this.drones.children.each((child) => {
      const drone = child as Phaser.Physics.Arcade.Image;
      const kind = drone.getData("kind") as string;
      const seed = Number(drone.getData("seed"));

      if (kind === "charger") {
        this.updateCharger(drone, danger);
      } else if (kind === "sweeper") {
        const axis = drone.getData("axis") as "x" | "y";
        const speed = 180 + danger * 12;
        if (axis === "x") {
          drone.setVelocity(Math.sin((this.time.now + seed) * 0.0018) > 0 ? speed : -speed, Math.sin(this.time.now * 0.002 + seed) * 28);
        } else {
          drone.setVelocity(Math.sin(this.time.now * 0.002 + seed) * 28, Math.sin((this.time.now + seed) * 0.0018) > 0 ? speed : -speed);
        }
      } else if (kind === "jammer") {
        const dir = new Phaser.Math.Vector2(this.gate.x - drone.x, this.gate.y - drone.y).normalize();
        drone.setVelocity(dir.x * (70 + danger * 12), dir.y * (70 + danger * 12));
        const jamDistance = Phaser.Math.Distance.Between(drone.x, drone.y, this.gate.x, this.gate.y);
        this.gate.setAlpha(jamDistance < 190 ? 0.35 + Math.sin(this.time.now * 0.018) * 0.2 : 1);
      } else {
        const dir = new Phaser.Math.Vector2(this.player.x - drone.x, this.player.y - drone.y).normalize();
        const wobble = Math.sin((this.time.now + seed) * 0.004) * 0.8;
        dir.rotate(wobble * dt);
        drone.setVelocity(dir.x * (90 + danger * 22), dir.y * (90 + danger * 22));
      }
      drone.rotation += dt * (kind === "charger" ? 4 : 2.5);
      return true;
    });

    this.mines.children.each((child) => {
      const mine = child as Phaser.Physics.Arcade.Image;
      mine.rotation += dt * 1.8;
      const pulse = 0.15 + Math.sin(this.time.now * 0.007 + Number(mine.getData("seed"))) * 0.025;
      mine.setScale(pulse);
      return true;
    });
  }

  private updateCharger(drone: Phaser.Physics.Arcade.Image, danger: number) {
    const state = (drone.getData("state") as string) || "tracking";
    const now = this.time.now;
    if (state === "tracking") {
      const dir = new Phaser.Math.Vector2(this.player.x - drone.x, this.player.y - drone.y).normalize();
      drone.setVelocity(dir.x * (70 + danger * 12), dir.y * (70 + danger * 12));
      if (Phaser.Math.Distance.Between(drone.x, drone.y, this.player.x, this.player.y) < 360) {
        drone.setData("state", "telegraph");
        drone.setData("chargeAt", now + 520);
        drone.setVelocity(0, 0);
        drone.setTint(0xffea73);
        this.telegraphLine(drone.x, drone.y, this.player.x, this.player.y);
      }
    } else if (state === "telegraph") {
      drone.setVelocity(0, 0);
      if (now > Number(drone.getData("chargeAt"))) {
        const dir = new Phaser.Math.Vector2(this.player.x - drone.x, this.player.y - drone.y).normalize();
        drone.setData("state", "charging");
        drone.setData("recoverAt", now + 480);
        drone.setVelocity(dir.x * (470 + danger * 24), dir.y * (470 + danger * 24));
        drone.setTint(0xff4f7b);
      }
    } else {
      if (now > Number(drone.getData("recoverAt"))) {
        drone.setData("state", "tracking");
        drone.clearTint();
      }
    }
  }

  private telegraphLine(x1: number, y1: number, x2: number, y2: number) {
    const line = this.add.line(0, 0, x1, y1, x2, y2, 0xffea73, 0.8).setOrigin(0).setDepth(2);
    this.tweens.add({
      targets: line,
      alpha: 0,
      duration: 520,
      ease: "Cubic.Out",
      onComplete: () => line.destroy(),
    });
  }

  private updateSpawns(dt: number) {
    const danger = this.danger();
    this.spawnTimer -= dt;
    this.mineTimer -= dt;
    this.pickupTimer -= dt;

    if (this.spawnTimer <= 0 && this.drones.countActive(true) < 4 + danger) {
      this.spawnDrone();
      this.spawnTimer = Math.max(0.72, 2.4 - danger * 0.24);
    }
    if (this.mineTimer <= 0 && this.mines.countActive(true) < 2 + Math.floor(danger / 2)) {
      this.spawnMine();
      this.mineTimer = Math.max(2.2, 6.5 - danger * 0.35);
    }
    if (this.pickupTimer <= 0) {
      this.spawnPickup();
      this.pickupTimer = Phaser.Math.FloatBetween(4.5, 7.5);
    }
  }

  private updateStyleChecks() {
    const checkNear = (group: Phaser.Physics.Arcade.Group, radius: number) => {
      group.children.each((child) => {
        const obj = child as Phaser.Physics.Arcade.Image;
        if (!obj.active) return true;
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, obj.x, obj.y);
        const last = Number(obj.getData("nearAt") || 0);
        if (dist < radius && this.time.now - last > 1200 && this.time.now > this.invulnerableUntil) {
          obj.setData("nearAt", this.time.now);
          this.run.nearMisses += 1;
          const points = 50 * this.run.combo;
          this.run.score += points;
          this.run.styleScore += points;
      this.popScore((this.player.x + obj.x) / 2, (this.player.y + obj.y) / 2 - 22, `NEAR ${this.map.enemyLabel} +${points}`);
          this.particles.emitParticleAt(this.player.x, this.player.y, 10);
          synth.blip("near");
        }
        return true;
      });
    };
    checkNear(this.drones, 92);
    checkNear(this.mines, 82);
  }

  private updateIntensity(dt: number) {
    const heat = this.heatLevel();
    this.heatPulse += dt * (1.8 + heat * 0.5);
    const pulse = 0.06 + Math.sin(this.heatPulse) * 0.035 + heat * 0.012;
    this.cameras.main.setBackgroundColor(
      Phaser.Display.Color.IntegerToColor(this.map.bg).rgba,
    );
    this.trail.setFrequency(Math.max(18, 70 - heat * 8));
    document.documentElement.dataset.heat = heat >= 5 ? "5" : heat >= 3 ? "3" : "1";
    this.ambientLines.forEach((line, index) => {
      line.setAlpha(Phaser.Math.Clamp(pulse + (index % 3) * 0.012, 0.04, 0.24));
    });
  }

  private collectGate() {
    const points = 240 * this.run.combo;
    this.run.score += points;
    this.run.delivered += 1;
    const wasDashing = this.time.now < this.dashUntil;
    const wasClutch = this.run.comboTime > 0 && this.run.comboTime < 0.75;
    if (wasDashing) {
      const bonus = 180 * this.run.combo;
      this.run.score += bonus;
      this.run.styleScore += bonus;
      this.run.dashDeliveries += 1;
      this.popScore(this.gate.x, this.gate.y + 24, `DASH ${this.map.gateLabel} +${bonus}`);
      this.hitStop(80, 0.25);
    }
    if (wasClutch) {
      const bonus = 120 * this.run.combo;
      this.run.score += bonus;
      this.run.styleScore += bonus;
      this.run.clutchDeliveries += 1;
      this.popScore(this.gate.x, this.gate.y + 54, `CLUTCH +${bonus}`);
    }
    this.run.combo = Math.min(6, this.run.combo + 1);
    this.run.maxCombo = Math.max(this.run.maxCombo, this.run.combo);
    this.run.comboTime = 3.6;
    this.particles.emitParticleAt(this.gate.x, this.gate.y, 42);
    this.popScore(this.gate.x, this.gate.y - 40, `+${points}`);
    this.cameras.main.flash(100, 37, 231, 255, false);
    this.cameras.main.shake(80, 0.003);
    this.placeGate();
    synth.blip("gate");
  }

  private collectPickup(obj: Phaser.Physics.Arcade.Image) {
    const kind = obj.getData("kind") as PickupKind;
    obj.disableBody(true, true);
    this.particles.emitParticleAt(obj.x, obj.y, 24);
    this.run.pickups += 1;
    if (kind === "star") {
      const points = 90 * this.run.combo;
      this.run.score += points;
      this.run.combo = Math.min(6, this.run.combo + 1);
      this.run.comboTime = Math.max(this.run.comboTime, 3.2);
      this.popScore(obj.x, obj.y, `${this.map.starLabel} +${points}`);
    } else if (kind === "battery") {
      this.dashUntil = Math.min(this.dashUntil, this.time.now - 1000);
      this.run.dashReady = 1;
      this.popScore(obj.x, obj.y, `${this.map.batteryLabel}: DASH`);
    } else {
      this.run.shield = true;
      this.player.setTint(0x98fff1);
      this.time.delayedCall(4200, () => {
        if (this.run.shield) {
          this.run.shield = false;
          this.player.clearTint();
        }
      });
      this.popScore(obj.x, obj.y, this.map.shieldLabel);
    }
    synth.blip("pickup");
  }

  private takeHit(obj: Phaser.Physics.Arcade.Image) {
    if (this.time.now < this.invulnerableUntil || !this.run.playing) return;
    obj.disableBody(true, true);
    this.particles.emitParticleAt(obj.x, obj.y, 36);
    if (this.run.shield) {
      this.run.shield = false;
      this.player.clearTint();
      this.invulnerableUntil = this.time.now + 650;
      this.popScore(this.player.x, this.player.y - 50, `${this.map.shieldLabel} BREAK`);
      this.cameras.main.shake(140, 0.007);
      synth.blip("hit");
      return;
    }
    this.run.lives -= 1;
    this.run.combo = 1;
    this.run.comboTime = 0;
    this.player.setTexture(this.tex("player"));
    this.player.setTint(0xff6c8f);
    this.invulnerableUntil = this.time.now + 1400;
    this.cameras.main.shake(230, 0.014);
    this.cameras.main.flash(130, 255, 85, 120, false);
    this.hitStop(110, 0.18);
    synth.blip("hit");
    this.time.delayedCall(260, () => this.player.clearTint());
    if (this.run.lives <= 0) {
      this.endRun();
    }
  }

  private endRun() {
    this.run.playing = false;
    this.run.gameOver = true;
    this.pausedMidRun = false;
    this.physics.pause();
    this.run.best = Math.max(this.run.best, this.run.score);
    localStorage.setItem(STORAGE_KEY, String(this.run.best));
    hud.rank.textContent = this.rankFor(this.run.score);
    hud.summary.textContent = `${this.run.score.toLocaleString()} points, ${this.run.delivered} deliveries, ${Math.round(this.run.elapsed)} seconds survived.`;
    hud.medals.innerHTML = "";
    const medals = [
      ["Style score", this.run.styleScore.toLocaleString()],
      ["Max combo", `x${this.run.maxCombo}`],
      ["Near misses", String(this.run.nearMisses)],
      ["Dash clears", String(this.run.enemiesCleared)],
      ["Dash deliveries", String(this.run.dashDeliveries)],
      ["Pickups", String(this.run.pickups)],
    ];
    for (const [label, value] of medals) {
      const item = document.createElement("div");
      item.className = "medal";
      item.innerHTML = `<span>${label}</span><strong>${value}</strong>`;
      hud.medals.appendChild(item);
    }
    hud.gameover.classList.remove("hidden");
    this.flashText(`${this.map.title} OVER`, this.map.hot);
    synth.blip("over");
    this.updateHud();
  }

  private placeGate() {
    const margin = 110;
    this.gate.setTexture(this.tex("gate"));
    this.gate.enableBody(true, Phaser.Math.Between(margin, WORLD.width - margin), Phaser.Math.Between(margin, WORLD.height - margin), true, true);
    this.tweens.add({
      targets: this.gate,
      scale: { from: 0.08, to: 0.18 },
      angle: { from: -16, to: 0 },
      duration: 230,
      ease: "Back.Out",
    });
  }

  private spawnDrone() {
    const pos = this.edgeSpawn();
    const drone = this.drones.create(pos.x, pos.y, this.tex("enemy")) as Phaser.Physics.Arcade.Image;
    const danger = this.danger();
    const roll = Phaser.Math.Between(1, 100);
    const kind =
      danger >= 5 && roll > 78
        ? "jammer"
        : danger >= 3 && roll > 58
          ? "charger"
          : danger >= 2 && roll > 40
            ? "sweeper"
            : "hunter";
    drone.setScale(kind === "charger" ? 0.18 : 0.16).setDepth(4);
    drone.setData("kind", kind);
    drone.setData("seed", Math.random() * 10000);
    drone.setData("axis", Phaser.Math.Between(0, 1) ? "x" : "y");
    if (kind === "charger") drone.setTint(0xff9b4a);
    if (kind === "sweeper") drone.setTint(0x25e7ff);
    if (kind === "jammer") drone.setTint(0xc878ff);
    drone.body!.setCircle(82, 56, 94);
    this.addGlow(drone, kind === "sweeper" ? this.map.accent : kind === "jammer" ? 0xc878ff : this.map.hot);
    if (kind !== "hunter") {
      this.popScore(pos.x, pos.y, `${kind.toUpperCase()} ${this.map.enemyLabel}`);
      synth.blip("elite");
    }
  }

  private spawnMine() {
    const mine = this.mines.create(Phaser.Math.Between(100, WORLD.width - 100), Phaser.Math.Between(110, WORLD.height - 90), this.tex("hazard")) as Phaser.Physics.Arcade.Image;
    mine.setScale(0.16).setDepth(3).setData("seed", Math.random() * 10000);
    mine.body!.setCircle(95, 68, 60);
    this.addGlow(mine, this.map.hot);
  }

  private spawnPickup() {
    const kinds: PickupKind[] = ["battery", "star", "shield"];
    const kind = Phaser.Utils.Array.GetRandom(kinds);
    const texture = this.tex(kind);
    const pickup = this.pickups.create(Phaser.Math.Between(90, WORLD.width - 90), Phaser.Math.Between(110, WORLD.height - 90), texture) as Phaser.Physics.Arcade.Image;
    pickup.setScale(0.14).setDepth(3).setData("kind", kind);
    pickup.body!.setCircle(88, 56, 70);
    this.tweens.add({
      targets: pickup,
      y: pickup.y - 12,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
    this.time.delayedCall(7800, () => {
      if (pickup.active) pickup.disableBody(true, true);
    });
  }

  private edgeSpawn() {
    const side = Phaser.Math.Between(0, 3);
    if (side === 0) return new Phaser.Math.Vector2(-30, Phaser.Math.Between(70, WORLD.height - 70));
    if (side === 1) return new Phaser.Math.Vector2(WORLD.width + 30, Phaser.Math.Between(70, WORLD.height - 70));
    if (side === 2) return new Phaser.Math.Vector2(Phaser.Math.Between(70, WORLD.width - 70), -30);
    return new Phaser.Math.Vector2(Phaser.Math.Between(70, WORLD.width - 70), WORLD.height + 30);
  }

  private danger() {
    return Math.min(8, Math.floor(this.run.elapsed / 14) + Math.floor(this.run.delivered / 5));
  }

  private heatLevel() {
    return Math.min(6, 1 + Math.floor(this.run.elapsed / 20) + Math.floor(this.run.combo / 3));
  }

  private addGlow(target: Phaser.GameObjects.Image, tint: number) {
    const glow = this.add.image(target.x, target.y, target.texture.key).setScale(target.scaleX * 1.35).setTint(tint).setAlpha(0.18).setDepth(target.depth - 1);
    this.tweens.add({
      targets: glow,
      alpha: { from: 0.1, to: 0.25 },
      scale: { from: glow.scaleX * 0.95, to: glow.scaleX * 1.12 },
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
      onUpdate: () => {
        glow.setPosition(target.x, target.y);
        glow.setVisible(target.visible);
      },
    });
  }

  private popScore(x: number, y: number, text: string) {
    const label = this.add.text(x, y, text, {
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize: "24px",
      fontStyle: "900",
      color: "#fff3d6",
      stroke: "#07101d",
      strokeThickness: 5,
    }).setOrigin(0.5).setDepth(20);
    this.tweens.add({
      targets: label,
      y: y - 42,
      alpha: 0,
      scale: 1.15,
      duration: 650,
      ease: "Cubic.Out",
      onComplete: () => label.destroy(),
    });
  }

  private hitStop(durationMs: number, scale = 0.3) {
    this.physics.world.timeScale = scale;
    this.tweens.timeScale = scale;
    window.setTimeout(() => {
      this.physics.world.timeScale = 1;
      this.tweens.timeScale = 1;
    }, durationMs);
  }

  private flashText(text: string, color: number) {
    const label = this.add.text(WORLD.width / 2, WORLD.height / 2, text, {
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize: "58px",
      fontStyle: "900",
      color: "#ffffff",
      stroke: Phaser.Display.Color.IntegerToColor(color).rgba,
      strokeThickness: 2,
    }).setOrigin(0.5).setDepth(30).setAlpha(0);
    this.tweens.add({
      targets: label,
      alpha: { from: 0, to: 1 },
      scale: { from: 0.85, to: 1.08 },
      duration: 130,
      yoyo: true,
      hold: 260,
      onComplete: () => label.destroy(),
    });
  }

  private rankFor(score: number) {
    if (score >= 18000) return `${this.map.rankPrefix} Legend`;
    if (score >= 11000) return `${this.map.rankPrefix} Master`;
    if (score >= 5500) return `${this.map.rankPrefix} Runner`;
    return `${this.map.rankPrefix} Rookie`;
  }

  private updateHud() {
    hud.score.textContent = this.run.score.toString().padStart(6, "0");
    hud.combo.textContent = `x${this.run.combo}`;
    hud.best.textContent = this.run.best.toString().padStart(6, "0");
    hud.dash.textContent = this.run.dashReady > 0.95 ? "READY" : `${Math.round(this.run.dashReady * 100)}%`;
    hud.heat.textContent = `L${this.heatLevel()}`;
    hud.style.textContent = this.run.styleScore.toString();
    hud.comboBar.style.width = `${Math.round((this.run.comboTime / 3.6) * 100)}%`;
    hud.lives.innerHTML = "";
    for (let i = 0; i < 3; i += 1) {
      const life = document.createElement("span");
      life.className = i < this.run.lives ? "life" : "life empty";
      hud.lives.appendChild(life);
    }
  }
}

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: "game",
  width: WORLD.width,
  height: WORLD.height,
  backgroundColor: "#070a12",
  physics: {
    default: "arcade",
    arcade: {
      debug: false,
    },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [GameScene],
  render: {
    pixelArt: false,
    antialias: true,
  },
});
