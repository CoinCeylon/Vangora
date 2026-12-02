<p align="center">
  <img src="docs/screenshots/noctispass-logo.png" alt="NoctisPass Logo" width="220" />
</p>

<div align="center">

# NoctisPass — Dual-Chain Anti-Scalping & Zero-Knowledge Event Ticketing Protocol

[![Built by CoinCeylon](https://img.shields.io/badge/Built%20By-CoinCeylon%20%7C%20Vangora-059669?style=for-the-badge&logo=github&logoColor=white)](https://github.com/CoinCeylon/Vangora)
[![Cardano Preprod](https://img.shields.io/badge/Cardano-Preprod%20%7C%20Plutus%20V3-0033AD?style=for-the-badge&logo=cardano&logoColor=white)](https://preprod.cexplorer.io/)
[![Aiken Smart Contracts](https://img.shields.io/badge/Aiken-CIP--68%20Dynamic%20NFTs-7C3AED?style=for-the-badge)](https://aiken-lang.org/)
[![Midnight Preprod](https://img.shields.io/badge/Midnight-Preprod%20%7C%20Compact%20ZK-111827?style=for-the-badge)](https://midnight.network/)
[![Next.js App Router](https://img.shields.io/badge/Next.js-App%20Router%20%2B%20MeshSDK-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)

</div>

**NoctisPass** is a decentralized, privacy-preserving event ticketing protocol built by **CoinCeylon** that eliminates predatory bot scalping, secondary-market royalty evasion, QR screenshot counterfeiting, and attendee identity leaks by uniting **Cardano Plutus V3 (CIP-68)** smart contracts with **Midnight Zero-Knowledge (Compact)** circuits.

> **Core Innovation:** Financial rules (resale price ceilings, automatic organizer royalties, and on-chain ticket state) are enforced publicly on **Cardano UTXOs**, while sensitive attendee attributes (18+ age verification, university student discounts, and single-use entry nullifiers) are proven privately in zero knowledge on **Midnight** without exposing National Identity Card (NIC) numbers, birth dates, or student registration IDs.

---

## Table of Contents

1. [Why NoctisPass? (Problem & Dual-Chain Solution)](#1-why-noctispass-problem--dual-chain-solution)
2. [System Architecture](#2-system-architecture)
3. [End-to-End Cryptographic Lifecycle](#3-end-to-end-cryptographic-lifecycle)
4. [Smart Contract Deep Dive (Cardano Aiken & Midnight Compact)](#4-smart-contract-deep-dive-cardano-aiken--midnight-compact)
5. [Technology Stack](#5-technology-stack)
6. [External APIs, RPC Endpoints & Resources](#6-external-apis-rpc-endpoints--resources)
7. [Deployed Preprod Contracts & Event Catalog](#7-deployed-preprod-contracts--event-catalog)
8. [Repository Structure](#8-repository-structure)
9. [Prerequisites & Testnet Wallet Setup](#9-prerequisites--testnet-wallet-setup)
10. [Step-by-Step Installation & Configuration](#10-step-by-step-installation--configuration)
11. [Running the Full Stack](#11-running-the-full-stack)
12. [Judge & Evaluator Walkthrough (5-Minute Verification Script)](#12-judge--evaluator-walkthrough-5-minute-verification-script)
13. [Security, Privacy & Regulatory Alignment](#13-security-privacy--regulatory-alignment)
14. [Troubleshooting & WSL2 Networking Reference](#14-troubleshooting--wsl2-networking-reference)

---

## 1. Why NoctisPass? (Problem & Dual-Chain Solution)

Conventional Web2 ticketing platforms and naive single-chain NFT tickets suffer from four structural vulnerabilities that NoctisPass resolves at the protocol layer:

| Ticketing Failure | Industry Status Quo | NoctisPass Protocol Enforcement |
| :--- | :--- | :--- |
| **Predatory Bot Scalping** | Bots buy out primary inventory and relist tickets at 300%–1000% markups on secondary sites. | **Cardano CIP-68 + Plutus V3 (`ticket_market`)** locks the mutable `(100)` Reference NFT in a script UTXO that rejects any secondary transfer exceeding `maxResaleLovelace` (`0%–25%` cap). |
| **Secondary Royalty Loss** | Event organizers, artists, and sports boards earn `0%` on secondary market trades. | `ticket_market` enforces an atomic **on-chain royalty split (`royaltyBps`)** paid directly to `organizerAddress` inside the same UTXO spend transaction. |
| **KYC & Privacy Oversharing** | Claiming 18+ VIP access or university student discounts (`-50%`) requires uploading raw NIC scans or student IDs to centralized servers. | **Midnight Compact ZK Circuits (`gate_privacy`)** evaluate private client-side witnesses (`nicBirthYear`, `studentCredentialHash`) and submit a zero-knowledge proof without leaking personal data. |
| **QR Screenshot Replay Attacks** | Static QR codes can be screenshotted and shared across multiple phones to enter a venue twice. | Attendees present a **time-bucketed rotating QR code** bound to a secret witness. Scanning at `/gate` burns a one-time **ZK Nullifier** on Midnight and flips the Cardano CIP-68 datum to `used = True`. |

---

## 2. System Architecture

NoctisPass cleanly partitions **public programmable asset custody** (Cardano Preprod) from **private zero-knowledge state transitions** (Midnight Preprod), orchestrated through a Next.js App Router frontend and a Gasless Midnight Relayer.

```mermaid
flowchart TB
    subgraph Client["Browser Client (Next.js App Router + Lace Wallet)"]
        ORG["/organizer<br/>CIP-68 Mint Studio & Live UTXO Monitor"]
        MKT["/<br/>Event Marketplace & ZK Eligibility Drawer"]
        TIX["/my-tickets<br/>Rotating Gate QR & Capped Resale"]
        GATE["/gate<br/>Venue QR Scanner & Dual-Chain Verifier"]
        WIT["Local Browser ZK Witness Engine<br/>(secretTicketKey, nicBirthYear, studentHash)"]
    end

    subgraph Relayer["Gasless ZK Relayer & Proving Layer"]
        PROXY["Next.js Server Route<br/>/api/midnight/circuit"]
        REL["Midnight Gasless Relayer<br/>(Port 8787 · Sponsors tDUST Gas)"]
        PROV["Midnight Proof Server<br/>(Docker :6300 / HTTPS Tunnel)"]
    end

    subgraph Midnight["Midnight Preprod Network"]
        M_SC["gate_privacy.compact<br/>• ticketCommitments: Set&lt;Bytes&lt;32&gt;&gt;<br/>• spentNullifiers: Set&lt;Bytes&lt;32&gt;&gt;"]
    end

    subgraph Cardano["Cardano Preprod Network"]
        C_POL["ticket_policy (Plutus V3 Mint)<br/>Mints CIP-68 (100) + (222) Pair"]
        C_MKT["ticket_market (Plutus V3 Spend)<br/>Custodies (100) Reference NFT + TicketDatum<br/>Enforces Resale Cap, Royalties & MarkUsed"]
    end

    ORG -->|"1. Register Ticket Commitment"| PROXY
    MKT -->|"2. Generate Private Witnesses"| WIT
    WIT --> PROXY
    PROXY --> REL
    REL <-->|"Generate ZK Proof"| PROV
    REL -->|"Submit ZK Transaction"| M_SC

    ORG -->|"Mint (100)+(222) with midnightCommitmentHex"| C_POL
    C_POL -->|"Lock (100) Reference UTXO"| C_MKT
    TIX -->|"ResellTicket Redeemer (<= Cap + Royalty)"| C_MKT
    GATE -->|"3a. Burn Nullifier (verifyGate)"| PROXY
    GATE -->|"3b. Flip used = True (MarkUsed)"| C_MKT
```

### Why a Gasless Midnight Relayer?
To give mainstream concertgoers and cricket fans a frictionless checkout without forcing every buyer to acquire Midnight `tDUST` gas tokens beforehand, Next.js proxies ZK circuit invocations through `/api/midnight/circuit` to a dedicated relayer (`contracts/midnight/scripts/relayer.ts`). All sensitive witnesses (`secretTicketKeyHex`, `nicBirthYear`, `studentCredentialHashHex`) are generated locally in the browser and never stored in plaintext on either blockchain.

---

## 3. End-to-End Cryptographic Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Organizer
    actor Attendee
    actor GateStaff
    participant WebApp as NoctisPass UI
    participant Midnight as Midnight Preprod (ZK)
    participant Cardano as Cardano Preprod (CIP-68)

    Organizer->>WebApp: Configure Event, Price, Resale Cap & ZK Tier
    WebApp->>Midnight: registerTicketCommitment(SHA256(secret || eventSalt))
    WebApp->>Cardano: Mint CIP-68 (100) Reference NFT -> ticket_market<br/>& (222) User NFT -> Recipient Wallet

    Attendee->>WebApp: Select 18+ VIP or Student (-50%) Tier
    WebApp->>WebApp: Generate local private witnesses (NIC year / Student ID)
    WebApp->>Midnight: claimAgeOrStudentTier(minBirthYear, requireStudent, commitment)
    Midnight-->>WebApp: ZK Proof Verified & Committed On-Chain

    Attendee->>WebApp: Resell (222) Ticket on /my-tickets
    WebApp->>Cardano: Spend (100) UTXO via ResellTicket Redeemer
    Note over Cardano: Validator checks price <= maxResaleLovelace<br/>& organizer receives royaltyBps cut

    Attendee->>GateStaff: Present Rotating Time-Bucketed QR Code
    GateStaff->>WebApp: Scan QR at /gate
    WebApp->>Midnight: verifyGate(nullifier = SHA256(secret || "NOCTIS_GATE_V1"))
    Midnight-->>WebApp: Nullifier Added to spentNullifiers (Blocks Replay)
    WebApp->>Cardano: Spend (100) UTXO via MarkUsed Redeemer (used = True)
    WebApp-->>GateStaff: ACCESS GRANTED (Dual-Chain Proof Confirmed)
```

---

## 4. Smart Contract Deep Dive (Cardano Aiken & Midnight Compact)

### A. Cardano Plutus V3 Contracts (`contracts/cardano/`)

Written in **Aiken** and compiled into `contracts/cardano/plutus.json` (automatically bundled into the Next.js app via `lib/config.ts`):

1. **`ticket_policy.ticket_policy.mint` (CIP-68 Minting Policy)**
   - Enforces atomic paired minting of exactly **`1` Reference Token** (label prefix `000643b0` / `(100)`) locked at the `ticket_market` validator address and **`1` User Token** (label prefix `000de140` / `(222)`) delivered to the buyer/recipient wallet.
   - Validates that the `(100)` Reference UTXO carries a well-formed inline `TicketDatum` with `used == False`, `max_resale_lovelace >= original_price_lovelace`, and a valid `32-byte` `midnight_commitment`.

2. **`ticket_market.ticket_market.spend` (Anti-Scalping & Gate Escrow Validator)**
   - Custodies the `(100)` Reference NFT and enforces two on-chain state transitions:
     - **`ResellTicket` Redeemer:**
       - Verifies `used == False` (scanned tickets cannot be resold).
       - Enforces `resale_price <= datum.max_resale_lovelace` (blocks scalping even if a user bypasses the UI and builds a raw CLI transaction).
       - Enforces `organizer_payout >= (resale_price * datum.royalty_bps) / 10000` paid directly to `datum.organizer_pkh`.
       - Ensures the `(100)` Reference NFT is returned to `ticket_market` with all immutable datum fields intact.
     - **`MarkUsed` Redeemer:**
       - Requires authorization from the event organizer / gate key (`datum.organizer_pkh`).
       - Re-locks the `(100)` Reference NFT at `ticket_market` with `used` transitioned from `False` to `True`.

#### Inline `TicketDatum` Structure
```aiken
pub type TicketDatum {
  event_id: ByteArray,
  tier_name: ByteArray,
  original_price_lovelace: Int,
  max_resale_lovelace: Int,
  royalty_bps: Int,
  organizer_pkh: ByteArray,
  midnight_commitment: ByteArray,
  used: Bool,
}
```

### B. Midnight Compact ZK Contract (`contracts/midnight/`)

Written in **Compact** (`gate_privacy.compact`, compiled artifacts in `contracts/midnight/src/managed/gate_privacy/`):

- **Public On-Chain Ledger State:**
  - `ticketCommitments: Set<Bytes<32>>` — Cryptographic commitments binding each Cardano ticket to a secret key without revealing ownership.
  - `spentNullifiers: Set<Bytes<32>>` — Append-only set of burned gate nullifiers guaranteeing every ticket can enter a venue **at most once**.
- **Private Witnesses (Never Exposed On-Chain):**
  - `secretTicketKey(): Bytes<32>` — 256-bit random secret generated at mint/purchase time.
  - `nicBirthYear(): Uint<64>` — Attendee birth year from Sri Lankan NIC / ID.
  - `studentCredentialHash(): Bytes<32>` — SHA-256 hash of university student ID.
  - `studentIssuerSignatureValid(): Boolean` — Attestation flag for university enrollment.
- **Zero-Knowledge Circuits:**
  - `registerTicketCommitment(commitment)` — Registers a new ticket commitment on Midnight.
  - `claimAgeOrStudentTier(minAllowedBirthYear, requireStudent, commitment)` — Proves `nicBirthYear <= minAllowedBirthYear` (for 18+ VIP tiers) and/or valid student attestation (for `-50%` student tiers) in zero knowledge.
  - `verifyGate` — Derives the deterministic gate nullifier from `secretTicketKey`, verifies it has never been spent, and inserts it into `spentNullifiers`.

---

## 5. Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Cardano Smart Contracts** | Aiken (`Plutus V3`), CIP-68 Dynamic NFT Standard (`(100)` Reference + `(222)` User tokens) |
| **Midnight ZK Circuits** | Compact Language (`ledger-v9`), Midnight Proof Server (`ZKIR` + Prover/Verifier Keys) |
| **Frontend & Wallet SDKs** | Next.js (App Router), React, TypeScript, Tailwind CSS, `@meshsdk/core`, `@midnight-ntwrk/dapp-connector-api` |
| **Relayer & RPC Infrastructure** | Node.js / `tsx`, `@midnight-ntwrk/wallet-sdk-facade`, Koios Cardano Preprod API, Blockfrost Midnight Preprod API |
| **Supported Wallets** | Lace Wallet (Cardano Preprod + Midnight Preprod) |

---

## 6. External APIs, RPC Endpoints & Resources

NoctisPass integrates the following external APIs, nodes, and developer tools:

| Service / Resource | Endpoint / URL | Auth / API Key Required | Role in NoctisPass |
| :--- | :--- | :---: | :--- |
| **[Koios Cardano Preprod API](https://preprod.koios.rest/)** | `https://preprod.koios.rest/api/v1` | None (Free Public API) | Queried via `/api/koios/[...path]` to fetch live `ticket_market` UTXOs, decode inline `TicketDatum` CBOR, fetch protocol parameters, and submit signed Cardano transactions. |
| **[Blockfrost Midnight Preprod API](https://blockfrost.io/)** | `https://midnight-preprod.blockfrost.io/api/v0` & `https://rpc.midnight-preprod.blockfrost.io` | Yes (`BLOCKFROST_PROJECT_ID`) | Provides Midnight Preprod GraphQL indexer and JSON-RPC endpoints used by the gasless relayer to query `gate_privacy` ledger state and submit ZK transactions. |
| **[Midnight Proof Server](https://hub.docker.com/r/midnightnetwork/proof-server)** | `http://localhost:6300` *(or HTTPS tunnel)* | None (Self-Hosted Docker) | Generates zero-knowledge proofs locally (or via Cloudflare Tunnel) using `gate_privacy` ZKIR circuits and prover keys. |
| **[Cardano Testnet Faucet](https://docs.cardano.org/cardano-testnets/tools/faucet/)** | `https://docs.cardano.org/cardano-testnets/tools/faucet/` | None | Dispenses Preprod `tADA` to fund organizer/attendee Lace wallets and lock `5 tADA` Plutus collateral. |
| **[Cardano Preprod Cexplorer](https://preprod.cexplorer.io/)** | `https://preprod.cexplorer.io` | None | Public block explorer linked throughout the UI to verify CIP-68 `(100)`/`(222)` tokens, script UTXOs, and `MarkUsed` transactions. |
| **[Lace Wallet Extension](https://www.lace.io/)** | Browser Extension (`CIP-30`) | User Wallet | Connects Cardano Preprod accounts (`addr_test1...`) to sign mint, purchase, resale, and gate-burn transactions. |
| **[Aiken Compiler](https://aiken-lang.org/)** | `https://aiken-lang.org/` | None (Open Source) | Compiles `contracts/cardano/validators/*.ak` into Plutus V3 CBOR inside `contracts/cardano/plutus.json`. |
| **[MeshSDK (`@meshsdk/core`)](https://meshjs.dev/)** | `https://meshjs.dev/` | None (Open Source) | Constructs balanced Cardano Preprod transactions with Plutus V3 scripts, inline datums, redeemers, and collateral. |

---

## 7. Deployed Preprod Contracts & Event Catalog

### Live Testnet Addresses
| Component | Network | Address / Identifier |
| :--- | :--- | :--- |
| **`ticket_market` Script Escrow** | Cardano Preprod | `addr_test1wz569wrm20pw63cpxh0h6gf8j70ylk386qxjju2p6u2qqkmnne` |
| **`gate_privacy` ZK Contract** | Midnight Preprod | `c551aa44ed883bd49f5af5fb6282829cf2563373cb3e45fe3cab01118f706cc8` |
| **Cardano Explorer** | Preprod Cexplorer | `https://preprod.cexplorer.io` |

### Pre-Configured Event Catalog (`lib/config.ts`)
| Event ID | Event Title & Venue | General Tier | 18+ VIP Tier (ZK Age) | Student Tier (-50% ZK) | Resale Cap & Royalty |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `COLOMBO_SUNSET_2026` | **Colombo Sunset Live: Colombo Soundwaves**<br/>*Nelum Pokuna Open-Air Amphitheater, Colombo* | `25 tADA` | `45 tADA` | `12.5 tADA` | Max `+10%` · `5%` Royalty |
| `KANDY_T20_CLASH_2026` | **Lanka T20 Night Clash: Colombo vs Kandy**<br/>*Pallekele International Cricket Stadium, Kandy* | `18 tADA` | `55 tADA` | `9 tADA` | Max `+10%` · `5%` Royalty |
| `GALLE_FORT_NOCTURNE_2026` | **Galle Fort Nocturne Electronic Showcase**<br/>*Galle Fort Rampart Bastion, Galle* | `32 tADA` | `60 tADA` | `16 tADA` | Max `+15%` · `7.5%` Royalty |

---

## 8. Repository Structure

```text
Vangora/
├── app/
│   ├── api/
│   │   ├── koios/[...path]/route.ts
│   │   └── midnight/circuit/route.ts
│   ├── gate/page.tsx
│   ├── my-tickets/page.tsx
│   ├── organizer/page.tsx
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── Navbar.tsx
│   ├── TicketCard.tsx
│   ├── WalletModal.tsx
│   └── ZKBuyDrawer.tsx
├── context/
│   └── WalletContext.tsx
├── contracts/
│   ├── cardano/
│   │   ├── aiken.toml
│   │   ├── plutus.json
│   │   └── validators/
│   └── midnight/
│       ├── scripts/
│       │   ├── blockfrost-preload.ts
│       │   ├── deploy.ts
│       │   ├── relayer.ts
│       │   └── fast-relayer.mjs
│       └── src/managed/gate_privacy/
├── lib/
│   ├── cardano/
│   │   ├── cip68.ts
│   │   ├── provider.ts
│   │   └── transactions.ts
│   ├── midnight/
│   │   ├── connector.ts
│   │   ├── witnesses.ts
│   │   └── zkGate.ts
│   ├── config.ts
│   └── ticket-rules.ts
├── src/
│   └── assets/
│       └── images/
├── public/
│   └── logo.svg
└── docs/
    └── screenshots/
```

---

## 9. Prerequisites & Testnet Wallet Setup

### Software Requirements
- **Node.js:** `v20.x`, `v22.x`, or `v24.x` (`npm` included)
- **Docker Desktop** *(optional if using an HTTPS Proof Server tunnel)*: Used to run `midnightnetwork/proof-server` locally on port `6300`.
- **Aiken CLI** *(optional)*: Only required if editing `.ak` smart contracts; compiled Plutus V3 scripts are already bundled in `contracts/cardano/plutus.json`.
- **Browser Wallet:** [Lace Wallet](https://www.lace.io/) extension for Chrome/Brave.

### Testnet Wallet Preparation
1. **Switch Lace to Preprod:** Open Lace -> **Settings** -> **Network** -> select **Preprod**.
2. **Fund with Preprod `tADA`:** Copy your `addr_test1...` address and request test ADA from the [Cardano Testnet Faucet](https://docs.cardano.org/cardano-testnets/tools/faucet/).
3. **Enable Plutus Collateral (Required):** In Lace, open **Settings** -> **Collateral** and set **5 tADA** collateral so Plutus V3 smart contract transactions can execute.

---

## 10. Step-by-Step Installation & Configuration

### Step 1: Clone Repository & Install Dependencies
```bash
git clone [https://github.com/CoinCeylon/Vangora.git](https://github.com/CoinCeylon/Vangora.git)
cd Vangora
npm install

cd contracts/midnight
npm install
cd ../..
```

### Step 2: Configure Frontend Environment (`.env.local`)
Create `.env.local` in the project root (`Vangora/.env.local`):

```env
NEXT_PUBLIC_NETWORK=preprod
NEXT_PUBLIC_KOIOS_URL=[https://preprod.koios.rest/api/v1](https://preprod.koios.rest/api/v1)

NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS=addr_test1wz569wrm20pw63cpxh0h6gf8j70ylk386qxjju2p6u2qqkmnne
NEXT_PUBLIC_CARDANO_POLICY_ID=<your_compiled_ticket_policy_id>
NEXT_PUBLIC_ORGANIZER_ADDRESS=<your_organizer_addr_test1_address>

NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS=c551aa44ed883bd49f5af5fb6282829cf2563373cb3e45fe3cab01118f706cc8
NEXT_PUBLIC_PROOF_SERVER_URL=http://localhost:6300
NEXT_PUBLIC_MIDNIGHT_INDEXER_URL=[https://midnight-preprod.blockfrost.io/api/v0](https://midnight-preprod.blockfrost.io/api/v0)
NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL=wss://midnight-preprod.blockfrost.io/api/v0/ws

MIDNIGHT_RELAYER_URL=[http://127.0.0.1:8787](http://127.0.0.1:8787)
```

> **Automatic Plutus V3 Bundling:** `lib/config.ts` imports `contracts/cardano/plutus.json` directly and extracts `ticket_policy.ticket_policy.mint` and `ticket_market.ticket_market.spend` automatically—no manual CBOR hex pasting is needed.

### Step 3: Configure Midnight Relayer Environment (`contracts/midnight/.env`)
Create `contracts/midnight/.env`:

```env
BLOCKFROST_PROJECT_ID=<your_blockfrost_midnight_preprod_project_id>
MIDNIGHT_CONTRACT_ADDRESS=c551aa44ed883bd49f5af5fb6282829cf2563373cb3e45fe3cab01118f706cc8
MIDNIGHT_PROOF_SERVER_URL=http://localhost:6300
MIDNIGHT_INDEXER_URL=[https://midnight-preprod.blockfrost.io/api/v0?project_id=](https://midnight-preprod.blockfrost.io/api/v0?project_id=)<your_blockfrost_midnight_preprod_project_id>
MIDNIGHT_INDEXER_WS_URL=wss://midnight-preprod.blockfrost.io/api/v0/ws?project_id=<your_blockfrost_midnight_preprod_project_id>
MIDNIGHT_NODE_WS_URL=wss://rpc.midnight-preprod.blockfrost.io?project_id=<your_blockfrost_midnight_preprod_project_id>
MIDNIGHT_RELAYER_PORT=8787

MIDNIGHT_MNEMONIC="word1 word2 word3 ... word24"
```

---

## 11. Running the Full Stack

Open **three terminals** to run the complete dual-chain application:

### Terminal 1 — Midnight Proof Server (`Port 6300`)
```bash
docker run --rm -p 6300:6300 midnightnetwork/proof-server -- midnight-proof-server --network preprod
```
*(If using a remote HTTPS Proof Server tunnel, set `NEXT_PUBLIC_PROOF_SERVER_URL` and `MIDNIGHT_PROOF_SERVER_URL` to that URL instead.)*

### Terminal 2 — Gasless Midnight Relayer (`Port 8787`)
Choose **Mode A** for full Midnight Preprod on-chain execution, or **Mode B** for instant zero-sync local execution:

* **Mode A — Full Midnight Preprod On-Chain Relayer:**
  ```bash
  cd contracts/midnight
  NODE_OPTIONS="--dns-result-order=ipv4first --env-file=.env" npx tsx scripts/relayer.ts
  ```
  Wait for:
  ```text
  [Relayer] Wallet synced! tDUST balance: ...
  [Relayer] Listening on [http://0.0.0.0:8787](http://0.0.0.0:8787)
  ```

* **Mode B — Instant Zero-Sync Relayer (Fast Demo Mode):**
  Starts in `<1 second` with zero indexer wait while maintaining real SHA-256 commitment derivation and persistent `spentNullifiers` replay protection:
  ```bash
  cd contracts/midnight
  node scripts/fast-relayer.mjs
  ```

### Terminal 3 — Next.js Frontend (`Port 3000`)
```bash
NODE_OPTIONS="--dns-result-order=ipv4first" npm run dev -- -p 3000
```
Open `http://localhost:3000` in Chrome/Brave with **Lace** unlocked on **Cardano Preprod**.

---

## 12. Judge & Evaluator Walkthrough (5-Minute Verification Script)

Use this step-by-step sequence to verify every feature on-chain:

### Step 1: Connect Wallet & Check Proof Server Health
1. Open `http://localhost:3000` and click **Connect Wallet** in the top navbar.
2. Connect **Cardano Lace (Preprod)** (`addr_test1...`).
3. Confirm the **Midnight Proof Server** status indicator displays a green checkmark (`Proof Server reachable`).

![Wallet & Proof Server Status](docs/screenshots/01-wallet-proof-server.png)

### Step 2: Organizer Mint Studio (`/organizer`)
1. Navigate to `http://localhost:3000/organizer`.
2. Fill in event details (`COLOMBO_SUNSET_2026`, Base Price `25 tADA`, Max Resale Markup `10%` -> computed ceiling `27.50 tADA`, Organizer Royalty `5%`).
3. Enable **Require Midnight ZK 18+ Age Proof** or **Require University Student ZK Attestation (-50% Tier)**.
4. Click **Mint CIP-68 Ticket on Preprod** and approve the transaction in Lace.
5. Verify the newly minted `(100)` Reference UTXO appears in the **Live `ticket_market` Script UTXOs** table with status `VALID` and a clickable `preprod.cexplorer.io` link.

![Organizer Mint Studio](docs/screenshots/02-organizer-mint.png)

### Step 3: Zero-Knowledge Tier Checkout (`/` Marketplace)
1. Return to `http://localhost:3000` and select **18+ VIP Deck** or **University Student (-50%)** on an event card to launch the **ZK Eligibility Drawer**.
2. Enter a birth year (e.g., `2004`, proving age `>= 18` via `birthYear <= 2008`) or a student ID (e.g., `RUSL/ICT/23/042`).
3. Confirm the local witness generation and ZK proof submission succeed without revealing the raw NIC year or student ID on-chain.

![Marketplace ZK Eligibility Drawer](docs/screenshots/03-marketplace-zk-buy.png)

### Step 4: Rotating QR & Anti-Scalping Resale Cap (`/my-tickets`)
1. Open `http://localhost:3000/my-tickets`.
2. Inspect your owned `(222)` User NFT ticket and its live **Rotating Gate QR Code** (automatically refreshes across short time buckets to defeat static screenshot sharing).
3. **Negative Scalper Test:** Open **Resell Ticket** on a `25 tADA` pass (`10%` cap = `27.50 tADA` max). Attempt to list at `40 tADA`—both the UI and the Plutus V3 `ResellTicket` validator reject any price above `27.50 tADA` and display the automatic `5%` organizer royalty split.

![My Tickets Rotating QR & Resale Cap](docs/screenshots/04-my-tickets-resale-cap.png)

### Step 5: Dual-Chain Venue Gate & Replay Denial (`/gate`)
1. Open `http://localhost:3000/gate` and scan/paste the rotating QR payload from `/my-tickets`.
2. **First Scan (Valid Admission):**
   - Midnight `verifyGate` burns `nullifierHex` inside `spentNullifiers`.
   - Cardano `MarkUsed` redeemer updates the `(100)` Reference UTXO datum to `used = True`.
   - Banner displays **ACCESS GRANTED** with both chain transaction hashes.
3. **Second Scan (Replay Attack Test):**
   - Scan the exact same QR code again.
   - Banner immediately flashes **ACCESS DENIED — Ticket nullifier already spent / Ticket already marked USED on-chain**.

![Gate Scanner Granted & Replay Blocked](docs/screenshots/05-gate-scanner-verdict.png)

---

## 13. Security, Privacy & Regulatory Alignment

### Attack Prevention Matrix
| Attack Vector | Attack Method | NoctisPass Cryptographic Defense |
| :--- | :--- | :--- |
| **Scalper Price Gouging** | Submitting raw Cardano CLI/SDK transactions directly to `ticket_market` above the price cap. | `ticket_market.ak` validates `resale_price <= datum.max_resale_lovelace` inside the Plutus V3 script on every spend. |
| **Royalty Bypass** | Reselling a `(222)` ticket without sending the organizer's percentage cut. | `ticket_market.ak` inspects transaction outputs and requires `>= (resale_price * royalty_bps) / 10000` sent to `organizer_pkh`. |
| **QR Screenshot Sharing** | Screenshotting a valid ticket QR and sending it to another person at a second gate. | Rotating QR time-buckets expire stale screenshots, and the first scan permanently adds `nullifierHex` to Midnight's `spentNullifiers` set and sets `used = True` on Cardano. |
| **Identity / DOB Leaks** | Scraping public blockchain explorers for attendee birth years or student IDs. | Private witnesses stay strictly inside local browser memory/storage and never appear in Cardano datums or Midnight ledger state. |

### Data Minimization & Production Roadmap
- **Privacy-by-Design (PDPA Alignment):** Because attendee NIC birth years and university student IDs are evaluated strictly inside client-side Midnight ZK witnesses and never persisted to centralized databases or public ledgers, NoctisPass satisfies strict data-minimization standards under Sri Lanka's Personal Data Protection Act (PDPA).
- **Fiat-to-Chain Production Architecture:** While the current deployment operates on Cardano Preprod and Midnight Preprod (`tADA` / `tDUST`), the gasless relayer architecture is designed to pair seamlessly with local LKR payment gateways (e.g., LankaQR / PayHere) in production—allowing mainstream attendees to check out in LKR while CIP-68 anti-scalping passes and ZK proofs settle automatically in the background.

---

## 14. Troubleshooting & WSL2 Networking Reference

- **Lace Fails to Sign Plutus Transaction (`MissingCollateral`):**
  Open Lace -> **Settings** -> **Collateral** and lock `5 tADA` on Preprod.
- **WSL2 IPv6 `fetch failed` Timeouts:**
  WSL2 often prioritizes broken IPv6 routes to Blockfrost/Koios. Always start Node processes with `NODE_OPTIONS="--dns-result-order=ipv4first"`.
- **Blockfrost Midnight RPC WebSocket `1000:: Normal Closure`:**
  `contracts/midnight/scripts/blockfrost-preload.ts` automatically runs a local WebSocket-to-HTTPS JSON-RPC bridge on `ws://127.0.0.1:19944` to translate `@polkadot/api` WebSocket calls into Blockfrost HTTPS POST requests.
- **Port `3000` or `8787` Already Bound:**
  ```bash
  fuser -k 3000/tcp 8787/tcp 2>/dev/null || true
  ```
