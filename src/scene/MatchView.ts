import { Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, type Texture } from 'three';
import { createSquad, pickLook, type Squad } from './kit';
import { Match, type Team } from './physics';
import { createGoal, createMarkings } from './table';
import { ballTexture } from './textures';

const STEP = 1 / 120;

/** A self-playing match that can be dropped into any scene, at any size. */
export class MatchView extends Group {
  readonly match = new Match();
  onGoal: () => void = () => {};
  private players: Mesh[] = [];
  private ball: Mesh;
  private grow = 1;
  private time = 0;
  private next = 0.6;
  private resetAt = 0;
  private turn: Team = 'home';
  private flicks = 0;
  private readonly q = new Quaternion();
  private readonly v = new Vector3();

  constructor(
    markings: Texture,
    private figureScale: number,
    squad: Squad = createSquad(),
  ) {
    super();
    this.add(createMarkings(markings), createGoal(-1), createGoal(1));
    const plastic = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
    this.match.discs.forEach((disc, i) => {
      const mesh =
        disc.team === 'ball'
          ? new Mesh(
              new SphereGeometry(disc.r, 24, 16),
              new MeshStandardMaterial({ map: ballTexture(), roughness: 0.35 }),
            )
          : new Mesh(pickLook(squad, disc.team, i), plastic);
      mesh.castShadow = mesh.receiveShadow = true;
      if (disc.team !== 'ball') this.players.push(mesh);
      this.add(mesh);
    });
    this.ball = this.children.at(-1) as Mesh;
    this.match.onGoal = () => {
      this.resetAt = this.time + 1.6;
      this.onGoal();
    };
    this.place(0);
  }

  /** 0 hides the players, 1 is full size. They pop up one after another. */
  setGrow(grow: number) {
    this.grow = grow;
  }

  update(dt: number) {
    this.time += dt;
    for (let t = dt; t > 0; t -= STEP) this.match.step(Math.min(t, STEP));
    if (this.resetAt && this.time > this.resetAt) {
      this.resetAt = 0;
      this.flicks = 0;
      this.match.kickOff();
      this.next = this.time + 0.7;
    } else if (!this.resetAt && this.time > this.next && this.match.settled) {
      if (++this.flicks > 12) this.resetAt = this.time;
      this.match.autoFlick(this.turn);
      this.turn = this.turn === 'home' ? 'away' : 'home';
      this.next = this.time + 0.5 + Math.random() * 0.6;
    }
    this.place(dt);
  }

  private place(dt: number) {
    const { ball } = this.match;
    this.players.forEach((mesh, i) => {
      const disc = this.match.discs[i];
      const t = Math.max(0, Math.min(1, this.grow * 1.7 - ((i * 5) % 22) * 0.032));
      const pop = t === 0 ? 0 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
      mesh.scale.setScalar(Math.max(0.0001, pop * this.figureScale));
      mesh.position.set(disc.x, 0, disc.z);
      mesh.rotation.y = Math.atan2(ball.x - disc.x, ball.z - disc.z);
    });
    this.ball.position.set(ball.x, ball.r, ball.z);
    this.ball.visible = this.grow > 0.4;
    const speed = Math.hypot(ball.vx, ball.vz);
    if (speed > 0.01 && dt) {
      this.v.set(ball.vz / speed, 0, -ball.vx / speed);
      this.ball.quaternion.premultiply(this.q.setFromAxisAngle(this.v, (speed * dt) / ball.r));
    }
  }
}
