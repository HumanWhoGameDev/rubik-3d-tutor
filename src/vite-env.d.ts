/// <reference types="vite/client" />

declare module 'cubejs' {
  export default class Cube {
    constructor(other?: unknown);
    static initSolver(): void;
    static fromString(str: string): Cube;
    static inverse(alg: string): string;
    move(alg: string): this;
    solve(maxDepth?: number): string;
    asString(): string;
    isSolved(): boolean;
    clone(): Cube;
  }
}
