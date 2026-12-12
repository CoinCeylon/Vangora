import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export type Witnesses<PS> = {
  secretTicketKey(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  nicBirthYear(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, bigint];
  studentCredentialHash(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  studentIssuerSignatureValid(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, boolean];
}

export type ImpureCircuits<PS> = {
  registerTicketCommitment(context: __compactRuntime.CircuitContext<PS>,
                           commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  claimAgeOrStudentTier(context: __compactRuntime.CircuitContext<PS>,
                        minAllowedBirthYear_0: bigint,
                        requireStudent_0: boolean,
                        commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  verifyAndConsumeGateEntry(context: __compactRuntime.CircuitContext<PS>,
                            eventSalt_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type ProvableCircuits<PS> = {
  registerTicketCommitment(context: __compactRuntime.CircuitContext<PS>,
                           commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  claimAgeOrStudentTier(context: __compactRuntime.CircuitContext<PS>,
                        minAllowedBirthYear_0: bigint,
                        requireStudent_0: boolean,
                        commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  verifyAndConsumeGateEntry(context: __compactRuntime.CircuitContext<PS>,
                            eventSalt_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type PureCircuits = {
}

export type Circuits<PS> = {
  registerTicketCommitment(context: __compactRuntime.CircuitContext<PS>,
                           commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  claimAgeOrStudentTier(context: __compactRuntime.CircuitContext<PS>,
                        minAllowedBirthYear_0: bigint,
                        requireStudent_0: boolean,
                        commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  verifyAndConsumeGateEntry(context: __compactRuntime.CircuitContext<PS>,
                            eventSalt_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type Ledger = {
  registeredCommitments: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  spentNullifiers: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  readonly verifiedStudentTickets: bigint;
}

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>): Promise<__compactRuntime.ConstructorResult<PS>>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
export declare const expectedVk: Record<string, string>;
export declare const circuitSignatures: __compactRuntime.CircuitSignatures;
export declare const declaredInterfaces: __compactRuntime.DeclaredInterfaces;
