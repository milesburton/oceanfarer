import type { GoodId } from '../content/goods.ts';
import type { PortId } from '../content/ports.ts';
import type { Role, ShipKind } from '../content/ships.ts';
import type { Hazard, Side } from './scene.ts';

export type Part = 'hull' | 'sails';
/** How much sail to carry: easy is safe, press is fast and hard on the ship. */
export type Canvas = 'easy' | 'plain' | 'press';
export type Ration = 'full' | 'short' | 'half';

export interface Batch {
  readonly good: GoodId;
  readonly amount: number;
  /** The day it came aboard. */
  readonly day: number;
}

export interface Sailor {
  readonly id: number;
  readonly name: string;
  readonly role: Role;
  /** 0 is dead, 100 is well. */
  readonly health: number;
  /** Days they can go without fresh food before scurvy. */
  readonly reserves: number;
  /** Days of fever left. */
  readonly fever: number;
  /** Days worked since they were last paid. */
  readonly unpaid: number;
}

export interface Passage {
  readonly to: PortId;
  readonly miles: number;
  readonly sailed: number;
  readonly days: number;
}

export type Ending = 'arrived' | 'foundered' | 'lost' | 'given-up';
export type Cause = 'scurvy' | 'fever' | 'hunger' | 'thirst' | 'overboard' | 'pirates';

export interface LogEntry {
  readonly day: number;
  readonly text: string;
  /** Why the automatic captain did it. */
  readonly why?: string;
}

export type Spending = 'sales' | 'cargo' | 'stores' | 'wages' | 'repairs' | 'lodging' | 'pirates';
/** What wore the hull: a storm is one steered through, weather is everything else. */
export type Battering = 'weather' | 'storm' | 'rocks' | 'pirates';
/** Shillings by what they went on, with days at sea and hull lost. */
export type Books = Readonly<Record<Spending, number>> & {
  readonly atSea: number;
  readonly hull: Readonly<Partial<Record<Battering, number>>>;
};

/** What the account at the end of the voyage is written from. */
export interface Tally {
  readonly deaths: Readonly<Partial<Record<Cause, number>>>;
  readonly spoiled: number;
  readonly jettisoned: number;
  readonly storms: number;
  readonly calms: number;
  /** Times she met each. */
  readonly rocks: number;
  readonly pirates: number;
  readonly overloadedDays: number;
  readonly deserters: number;
  readonly ports: readonly PortId[];
  /** Stopped by a Navy patrol looking for slave ships. */
  readonly patrolled?: true;
  /** Missing from voyages saved before there were books. */
  readonly books?: Books;
}

export interface Voyage {
  readonly seed: number;
  /** Day 0 is 1 March 1825. */
  readonly day: number;
  readonly auto: boolean;
  /** The port she is in, or last left. */
  readonly port: PortId;
  readonly inPortSince: number;
  /** Set only while at sea. */
  readonly passage?: Passage;
  /** A storm, rocks or pirates being steered through now. The day waits for it. */
  readonly hazard?: Hazard;
  /** The day of the last hazard, so each is met once. */
  readonly faced: number;
  /** Leave every hazard to the mate. */
  readonly mateSteers: boolean;
  readonly ended?: { readonly how: Ending; readonly text: string };
  /** Shillings. */
  readonly money: number;
  readonly ship: { readonly kind: ShipKind; readonly hull: number; readonly sails: number };
  readonly stores: readonly Batch[];
  /** Cargo sold in this port so far, which brings its price down. */
  readonly sold: Readonly<Partial<Record<GoodId, number>>>;
  readonly crew: readonly Sailor[];
  readonly nextSailor: number;
  readonly morale: number;
  readonly canvas: Canvas;
  readonly ration: Ration;
  /** Parts already mended today. */
  readonly mended: readonly Part[];
  readonly log: readonly LogEntry[];
  readonly tally: Tally;
}

type Order =
  | { readonly type: 'chooseShip'; readonly kind: ShipKind }
  | { readonly type: 'buy'; readonly good: GoodId; readonly amount: number }
  | { readonly type: 'sell'; readonly good: GoodId; readonly amount: number }
  | { readonly type: 'jettison'; readonly good: GoodId; readonly amount: number }
  | { readonly type: 'hire'; readonly role: Role }
  | { readonly type: 'dismiss'; readonly id: number }
  | { readonly type: 'payCrew' }
  /** Uses spares, at sea or in port. */
  | { readonly type: 'mend'; readonly part: Part }
  /** Pays a shipwright, in port only. */
  | { readonly type: 'refit'; readonly part: Part }
  | { readonly type: 'setCanvas'; readonly canvas: Canvas }
  | { readonly type: 'setRation'; readonly ration: Ration }
  | { readonly type: 'sail'; readonly to: PortId }
  /** At the helm in a hazard. Rudder -1 is hard to port; sail 1 is all she has. */
  | { readonly type: 'steer'; readonly rudder: number; readonly sail: number }
  | { readonly type: 'fire'; readonly side: Side }
  /** Pays pirates to go away. */
  | { readonly type: 'bargain' }
  /** Hands this hazard to the mate, or takes it back. */
  | { readonly type: 'handOver'; readonly on: boolean }
  | { readonly type: 'setMateSteers'; readonly on: boolean }
  | { readonly type: 'giveUp' }
  | { readonly type: 'setAuto'; readonly on: boolean };

export type Command = Order & { readonly why?: string };
