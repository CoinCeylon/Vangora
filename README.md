<div align="center">
  <img src="src/assets/images/noctispass-logo.gif" alt="NoctisPass Logo" width="520" />






# 🌙 NoctisPass — Privacy-Preserving Anti-Scalping Ticketing on Cardano & Midnight
</div>


<div align="center">
  <img src="src/assets/images/noctispass-logo.svg" alt="NoctisPass Logo" width="320" />

[![Cardano Preprod](https://img.shields.io/badge/Cardano-Preprod%20Plutus%20V3-0033AD?logo=cardano&logoColor=white)](https://preprod.cexplorer.io)
[![Midnight Network](https://img.shields.io/badge/Midnight-Ledger%209%20ZK%20Proofs-6D28D9)](https://docs.midnight.network)
[![CIP-68 Standard](https://img.shields.io/badge/Token%20Standard-CIP--68%20(100)%20%2B%20(222)-10B981)](https://cips.cardano.org/cip/CIP-68)
[![Next.js 15](https://img.shields.io/badge/Frontend-Next.js%2015%20%2B%20TypeScript-09090B?logo=nextdotjs)](https://nextjs.org)

**NoctisPass** is a dual-chain Web3 event ticketing platform built on **Cardano (Plutus V3 + CIP-68)** and **Midnight Network (Zero-Knowledge Proofs)**. It enforces resale price ceilings on-chain, automates secondary-market organizer royalties, prevents static QR screenshot sharing at venue entrances, and verifies attendee eligibility (such as **18+ VIP access** or **University Student discounts**) without exposing personal identity data on-chain.

---

## 🎬 Demo Video

[![Watch NoctisPass Full End-to-End Demo](https://img.shields.io/badge/▶_Watch_Full_Demo_Video-YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtu.be/cQRMCDInc1M)

</div>

</div>

**What This Walkthrough Covers:**
- **Wallet & Proof Server Setup:** Connecting **Lace Wallet** (`Cardano #0` + `Midnight #0`), verifying `Proof Server Reachable`, and syncing live Preprod UTXOs via Koios.
- **Zero-Knowledge Ticket Checkout (`/`):** Unlocking the **University Student (`-50%`)** tier via a local Midnight ZK proof without exposing personal credentials on-chain, and minting the atomic **CIP-68 `(100)` + `(222)`** NFT pair.
- **Anti-Screenshot QR & Gate Verification (`/my-tickets` → `/gate`):** Presenting the **15-second rotating gate QR**, burning the single-use Midnight ZK nullifier at the gate scanner, and executing `MarkUsed` on Cardano Preprod.
- **Deposit Reclaim & Organizer Studio (`/my-tickets` → `/organizer`):** Burning a used ticket to reclaim the locked `~2.5 tADA` deposit and minting a new event with on-chain resale caps and organizer royalties.

---

---


## 📑 Table of Contents

- [🎬 Demo Video](#-demo-video)
- [🎯 Problem Statement & Target Audience](#-problem-statement--target-audience)
1. [✨ Why NoctisPass Is Unique (Business & Engineering Value)](#-1-why-noctispass-is-unique-business--engineering-value)
2. [🏗️ System Architecture & Tech Stack](#️-2-system-architecture--tech-stack)
3. [🔄 End-to-End Cryptographic Lifecycle](#-3-end-to-end-cryptographic-lifecycle)
4. [🎭 System Roles & Navigation](#-4-system-roles--navigation)
5. [⚡ Setup Modes: Without Syncing (Best) vs. With Syncing (Docker)](#-5-setup-modes-without-syncing-best-vs-with-syncing-docker)
6. [🔗 Prerequisites, APIs & Explorer Links](#-6-prerequisites-apis--explorer-links)
7. [👛 Beginner's Guide: Lace Wallet, Free tADA & Collateral](#-7-beginners-guide-lace-wallet-free-tada--collateral)
8. [⚙️ Installation & Environment Configuration](#️-8-installation--environment-configuration)
9. [🚀 Running the Application](#-9-running-the-application)
10. [🧭 Complete Step-by-Step User Walkthrough](#-10-complete-step-by-step-user-walkthrough)
11. [💸 How Money Moves On-Chain (Financial Flow)](#-11-how-money-moves-on-chain-financial-flow)
12. [🩹 Troubleshooting](#-12-troubleshooting)
- [🌱 Viability & Sustainability](#-viability--sustainability)

---

## 🎯 Problem Statement & Target Audience

### 🔍 The Problem We Are Solving
- **Bot Scalping & Predatory Markups:** Automated bots buy out primary ticket inventory within seconds and relist passes on secondary markets at `300%–1000%` markups, pricing genuine fans out of events.
- **Zero Secondary-Market Royalties for Organizers:** Once a traditional ticket leaves the primary box office, artists, event organizers, and venues earn nothing from secondary resales—even though their event creates the value.
- **Static QR Fraud & Screenshot Sharing:** Standard digital tickets rely on static barcodes or QR codes that can be screenshotted, duplicated, and shared across messaging apps, causing gate congestion and invalid entry disputes.
- **Invasive KYC & Privacy Exposure:** Verifying age-restricted tiers (`18+`) or student discounts typically forces attendees to upload sensitive identity documents to centralized databases or expose personal attributes publicly on-chain.
- **Our Solution:** NoctisPass combines **Cardano (Plutus V3 + CIP-68)** deterministic smart contracts with **Midnight Network Zero-Knowledge Proofs** to enforce hard resale price ceilings (`0%–25%`), automate peer-to-peer organizer royalties (`royalty_bps`), verify age and student eligibility privately in the browser without exposing personal data, and secure venue entry with 15-second rotating QR codes backed by single-use ZK nullifier burns.

### 👥 Target Audience
- **🎪 Event Organizers, Promoters & Festival Producers:** Independent concert organizers, university cultural committees, and venue promoters who want guaranteed secondary-market royalties, protection against scalpers damaging brand reputation, and instant UTXO deposit recovery (`2.5 tADA` per ticket) after events conclude.
- **🎟️ Concertgoers, Sports Fans & University Students:** Attendees seeking fair face-value or capped resale access, verifiable authenticity, collectible CIP-68 `(222)` NFT souvenirs, and private eligibility verification (such as unlocking `50%` student discounts or `18+` VIP passes without surrendering personal ID documents).
- **🚧 Venue Operators & Gate Security Teams:** Front-of-house turnstile staff who need fast, tamper-proof ticket validation that stops screenshot sharing and duplicate entry attempts in real time.
- **🎫 Ethical Secondary-Market Buyers:** Fans purchasing last-minute tickets peer-to-peer who want cryptographic proof that a pass is genuine, unused, and priced within the organizer's authorized ceiling.

---

## ✨ 1. Why NoctisPass Is Unique (Business & Engineering Value)

Traditional Web2 ticketing platforms—and basic NFT ticket apps—suffer from four recurring issues: scalper bots buying out supply and reselling at extreme markups, event organizers earning nothing from secondary resales, static QR codes being screenshotted and shared, and invasive KYC forms that expose customer data. NoctisPass addresses all four at the smart-contract level:

- 🛡️ **On-Chain Anti-Scalping Price Ceilings (`ResellTicket`):**
  Every ticket is minted as an atomic **CIP-68 token pair**—a `(222)` User NFT held by the fan and a `(100)` Reference NFT locked inside the `ticket_market` Plutus V3 smart contract (`addr_test1wru7...`). The organizer sets a strict maximum resale markup (`0%` to `25%`) at mint time. Any transaction attempting to resell a ticket above `max_resale_price_lovelace` is rejected on-chain by the Cardano validator.
- 💰 **Automated Secondary-Market Royalties (`royalty_bps`):**
  When a fan resells a ticket peer-to-peer, the smart contract automatically splits the payment in a single atomic transaction: the organizer's royalty percentage (`royalty_bps`) goes straight to `organizer_pkh`, and the net balance goes directly to the seller—with no middleman platform holding funds.
- 🔐 **Zero-Knowledge Tier Eligibility (Privacy-First):**
  Fans unlock restricted tiers—such as **18+ VIP Deck** (`birthYear <= 2008`) or **University Student (`-50%` discount)**—by generating a **Midnight Zero-Knowledge Proof** locally in their browser. Only a cryptographic commitment hash is stored on-chain; names, birth years, and student IDs stay private in the user's browser.
- ⏱️ **Anti-Screenshot 15-Second Rotating QR + Nullifier Burn (`/gate`):**
  Tickets in `/my-tickets` display a live QR code that rotates every **15 seconds**. At the venue entrance, the Gate Scanner burns the ticket's single-use Midnight ZK `nullifierHex` and updates the Cardano `(100)` Reference datum to `is_used = True` (`MarkUsed`). Reusing an old screenshot or scanning the same pass twice triggers an immediate **ENTRY DENIED** replay block.
- 🔥 **Post-Event Treasury Recovery (`BurnExpired`):**
  On Cardano, each `(100)` Reference UTXO locks **`2.5 tADA`** inside the smart contract as a minimum-UTXO deposit. Once an event ends or tickets are used, the organizer can click **Burn & Reclaim** in `/organizer` to permanently burn the `(100)` Reference NFT and refund the **`2.5 tADA` deposit** back into their wallet—while the fan keeps their `(222)` NFT as a collectible digital souvenir.
- 🪪 **Passwordless Smart Wallet Detection + `"View As"` Pill (`/portal`):**
  NoctisPass replaces Web2 email/password sign-up walls with cryptographic wallet identity. Your connected CIP-30 wallet (`Lace`) proves on-chain authority (`organizer_pkh`, `gate_operator_pkh`, or `(222)` ticket ownership), while a non-blocking floating **`"View As"` pill** lets evaluators switch between **Fan**, **Organizer**, and **Gate** perspectives in one click.

---

## 🏗️ 2. System Architecture & Tech Stack

NoctisPass cleanly partitions **public programmable asset custody** (Cardano Preprod) from **private zero-knowledge state transitions** (Midnight Preprod), orchestrated through a Next.js App Router frontend and a Gasless Midnight Relayer.

```mermaid
flowchart TB
    subgraph FE["Next.js 15 App Router Frontend (:3000)"]
        direction LR
        MKT["/ Marketplace<br/>ZK Tier Checkout"]
        ORG["/organizer Studio<br/>Mint & Burn Reclaim"]
        VLT["/my-tickets Vault<br/>15s QR & Capped Resale"]
        GAT["/gate Scanner<br/>Turnstile Verification"]
    end

    subgraph WAL["Wallet & Zero-Sync Data Layer"]
        direction LR
        LACE["Lace CIP-30 Wallet<br/>Cardano #0 & Midnight #0"]
        KOIOS["Koios Preprod REST Proxy<br/>/api/koios (No-Sync)"]
    end

    subgraph ADA["Cardano Preprod (Public Programmable Custody)"]
        direction TB
        POL["ticket_policy.ak (Plutus V3)<br/>Mints & Burns CIP-68 (100) + (222) Pairs"]
        MKT_SC["ticket_market.ak (addr_test1wru7...)<br/>Locks (100) Reference UTXO + 2.5 tADA<br/>Enforces Resale Cap, Royalties, MarkUsed & BurnExpired"]
        POL <--> MKT_SC
    end

    subgraph MID["Midnight Preprod & Relayer (Private ZK State)"]
        direction TB
        ZKP["Browser ZK Witness & Proof Server (:6300)<br/>Private 18+ Age & Student (-50%) Proofs"]
        REL["Midnight Relayer (:8787) & Ledger 9<br/>Single-Use Nullifier Burn & Anti-Replay"]
        ZKP <--> REL
    end

    FE <-->|"Sign Tx & CIP-8"| LACE
    FE <-->|"Query UTXOs & Submit"| KOIOS
    LACE -->|"Submit Plutus V3 Tx"| MKT_SC
    KOIOS <-->|"Live Ledger State"| MKT_SC
    FE <-->|"Generate ZK Witness"| ZKP
    GAT <-->|"Verify Bucket & Burn Nullifier"| REL
    MKT_SC <-.->|"Cross-Chain Commitment & Nullifier Binding"| REL
```

| Layer | Technologies Used | Purpose in NoctisPass |
| :--- | :--- | :--- |
| **🎨 Frontend & UX** | **Next.js 15** (App Router), **React**, **TypeScript**, **Tailwind CSS**, **Lucide Icons**, **PWA Service Worker** | Responsive dark-mode UI, client-side QR generator/scanner, and non-blocking `RoleViewPill` persona switcher. |
| **⛓️ Cardano Smart Contracts** | **Aiken**, **Plutus V3**, **CIP-68 Token Standard** | `ticket_policy.ak` (minting/burning `(100)` + `(222)` pairs) and `ticket_market.ak` (`BuyPrimary`, `ResellTicket`, `MarkUsed`, `BurnExpired`). |
| **🔌 Cardano SDK & Data** | **MeshSDK (`@meshsdk/core`)**, **CIP-30 Wallet API (`Lace`)**, **Koios Preprod REST API** | Builds and signs Plutus V3 transactions in-browser and queries live UTXOs/protocol parameters without running a local Cardano node. |
| **🌑 Midnight Privacy Layer** | **Midnight Network (Ledger 9)**, **ZK Eligibility Circuits**, **Midnight Proof Server (`:6300`)** | Proves 18+ age and student eligibility locally via zero-knowledge witnesses and blocks double-entry via `spentNullifiers`. |
| **⚡ Relayer & Runtime** | **Node.js (v20/v22)**, **`fast-relayer.mjs` (`:8787`)**, **Docker & Docker Compose** | Supports instant no-sync local execution or full Dockerized Midnight proof generation and gateway verification. |

---

## 🔄 3. End-to-End Cryptographic Lifecycle

Every ticket in NoctisPass progresses through **five cryptographically enforced stages** across Cardano and Midnight:

```mermaid
sequenceDiagram
    autonumber
    actor Org as Organizer
    actor Fan as Fan (Buyer / Holder)
    actor Gate as Venue Gate
    participant Cardano as Cardano Preprod (Plutus V3)
    participant Midnight as Midnight ZK & Relayer

    rect rgb(20, 35, 30)
        Note over Org,Cardano: 1. Parameterized CIP-68 Pair Minting
        Org->>Cardano: Mint CIP-68 Pair (ticket_policy.ak)
        Cardano-->>Cardano: Lock (100) Reference NFT + 2.5 tADA at ticket_market
        Cardano-->>Fan: Deliver (222) User NFT to Wallet
    end

    rect rgb(30, 22, 48)
        Note over Fan,Midnight: 2. Zero-Knowledge Eligibility & Checkout
        Fan->>Midnight: Generate Local ZK Witness (18+ Age / Student -50%)
        Midnight-->>Fan: Return commitmentHex & Single-Use nullifierHex
        Fan->>Cardano: BuyPrimary Tx (Pay Ticket Price + Commitment)
    end

    rect rgb(22, 32, 46)
        Note over Fan,Cardano: 3. Anti-Scalping P2P Secondary Resale (ResellTicket)
        Fan->>Cardano: Resell (222) NFT (Validate price <= max_resale_price)
        Cardano-->>Org: Auto-Split Organizer Royalty (royalty_bps)
        Cardano-->>Fan: Transfer Net Resale Payout & Move (222) NFT
    end

    rect rgb(42, 24, 28)
        Note over Fan,Gate: 4. 15s Rotating QR Check-In & Anti-Replay (MarkUsed)
        Fan->>Gate: Present 15-Second Time-Bucketed QR Payload
        Gate->>Midnight: Burn Single-Use nullifierHex
        Midnight-->>Gate: Nullifier Spent (Blocks Future Replay / Screenshots)
        Gate->>Cardano: Execute MarkUsed (Update Datum is_used = True)
        Cardano-->>Gate: ACCESS GRANTED — ZK VERIFIED
    end

    rect rgb(38, 32, 18)
        Note over Org,Cardano: 5. Post-Event Reference Burn & Treasury Reclaim (BurnExpired)
        Org->>Cardano: Spend (100) UTXO (BurnExpired) + Burn -1 Token (BurnTicketPair)
        Cardano-->>Org: Refund Locked 2.5 tADA Deposit to Organizer Wallet
    end
```
---

## 🎭 4. System Roles & Navigation

NoctisPass serves **three distinct personas** across **five routes**:

| Role / Persona | Route | On-Chain Authority | Core Capabilities |
| :--- | :--- | :--- | :--- |
| **🎟️ Customer / Fan (Buyer)** | `/` (**Marketplace**) | Buyer Lace Wallet + Midnight ZK Proof | Browses upcoming events, proves 18+ or student eligibility privately via ZK witness, and mints/buys CIP-68 passes. |
| **📲 Customer / Fan (Holder)** | `/my-tickets` (**Ticket Vault**) | Holder of CIP-68 `(222)` User NFT | Displays 15-second rotating gate QR codes and resells tickets P2P strictly within the on-chain price cap. |
| **🏛️ Event Organizer (Admin)** | `/organizer` (**Organizer Studio**) | `organizer_pkh` in `TicketDatum` | Configures supply, base price, resale cap (`0%–25%`), and royalty `%`; mints CIP-68 pairs; monitors script UTXOs; burns expired passes to reclaim `2.5 tADA`. |
| **🚧 Venue Gate Operator** | `/gate` (**Gate Scanner**) | `gate_operator_pkh` + Midnight Relayer | Scans rotating QR codes at the door, burns single-use ZK nullifiers, and updates Cardano `(100)` UTXOs to `is_used = True`. |
| **🧭 Identity & Demo Router** | `/portal` (**Role Hub**) | CIP-30 Wallet Inspection | Auto-detects connected wallet roles and provides a one-click **"View As"** switcher (`Fan` / `Organizer` / `Gate`). |

---

## ⚡ 5. Setup Modes: Without Syncing (Best) vs. With Syncing (Docker)

NoctisPass supports **two execution modes** depending on your hardware and whether you want to run Docker containers:

| Feature / Aspect | ⚡ Option A: Without Syncing (No-Sync Mode — ****) | 🐳 Option B: With Syncing (Full Docker Stack) |
| :--- | :--- | :--- |
| **Best For** | Laptops, rapid testing, hackathons, and single-wallet live demos | Production-grade ZK circuit proving and live Midnight gateway verification |
| **Blockchain Sync Time** | **No local sync** (queries Cardano Preprod live via Koios API proxy) | **Several minutes to hours** depending on Midnight node/proof server sync |
| **Docker Required?** | **No** — runs using Node.js only | **Yes** — requires Docker Desktop (`4+ GB` RAM allocated) |
| **Cardano Minting, Buying, P2P Resale & `BurnExpired`** | **Live on Cardano Preprod** | **Live on Cardano Preprod** |
| **Gate Scanner (`/gate`) & Midnight ZK Checks** | **Testable locally** via `fast-relayer.mjs` (`:8787`) or built-in local commitment & `.spent-nullifiers.json` replay tracking (**does not run** the external Midnight Proof Server or live Midnight gateway checker) | Runs the full **Midnight Proof Server (`:6300`)** + **Midnight Gateway Relayer (`:8787`)** for hardware-level ZK proof generation and live Midnight Preprod gateway checks |

> 💡 **Which one should you choose?**
> Choose **Option A (Without Syncing)** for most development, testing, and demo sessions—it starts in seconds with no local chain syncing, executes real Plutus V3 smart-contract transactions on Cardano Preprod, and still lets you test `/gate` QR verification and replay-attack blocking locally. Switch to **Option B (With Docker)** when you have Docker installed and want to test full Midnight Proof Server (`:6300`) and live Midnight gateway checker verification.

---

## 🔗 6. Prerequisites, APIs & Explorer Links

### 📦 Software Prerequisites
- **Node.js (v20 or v22 LTS):** [https://nodejs.org/](https://nodejs.org/)
- **Lace Wallet Browser Extension (Chrome / Brave / Edge):** [https://www.lace.io/](https://www.lace.io/)
- **Docker Desktop (Only needed for Option B — Full Midnight Proof Server & Gateway):** [https://www.docker.com/products/docker-desktop/](https://www.docker.com/products/docker-desktop/)
- **Aiken Compiler (Optional — compiled Plutus V3 scripts are already bundled in `contracts/cardano/plutus.json`):** [https://aiken-lang.org/](https://aiken-lang.org/)

### 🌐 APIs & Blockchain Explorers Used
- **🚰 Cardano Preprod Testnet Faucet (Free tADA):** [https://docs.cardano.org/cardano-testnets/tools/faucet/](https://docs.cardano.org/cardano-testnets/tools/faucet/)
- **📡 Koios Preprod REST API (No-Sync Cardano Provider):** `https://preprod.koios.rest/api/v1` (proxied locally via `/api/koios` — **no API key required**)
- **🔍 Cardano Preprod Block Explorer (Cexplorer):** [https://preprod.cexplorer.io](https://preprod.cexplorer.io)
- **🌑 Midnight Preprod Indexer API:** `https://indexer.preprod.midnight.network/api/v0`

---

## 👛 7. Beginner's Guide: Lace Wallet, Free tADA & Collateral

If you are brand new to Cardano or using the multi-chain **Lace Wallet (Cardano + Midnight)**, follow these steps once to prepare your wallet:

### Step 7.1: Install Lace & Switch to Preprod Testnet
1. Install the **Lace Wallet** browser extension from [https://www.lace.io/](https://www.lace.io/) and create a wallet (write down your 24-word recovery phrase securely).
2. Open Lace, click the **Gear Icon (Settings)** in the bottom dock, select **Network**, and switch from `Mainnet` to **`Preprod`** (confirm **`Testnet`** and **`Synced`** appear in the Lace menu).
3. Click **Receive** and copy your Cardano testnet address (it starts with **`addr_test1...`**).

### Step 7.2: Claim Free Test ADA (`tADA`)
1. Open the **Cardano Preprod Faucet**: [https://docs.cardano.org/cardano-testnets/tools/faucet/](https://docs.cardano.org/cardano-testnets/tools/faucet/)
2. Select **Environment: Preprod Testnet** and **Action: Receive test ADA**.
3. Paste your `addr_test1...` address, complete the CAPTCHA, and click **Request Funds**.
4. Wait ~20–30 seconds until **`10,000 tADA`** appears in your Lace wallet.

### Step 7.3: Enable Wallet Collateral (Required for Smart Contracts)
> **Why is Collateral hidden inside Account Center?** In the newer multi-chain **Lace Wallet**, your wallet manages separate **`Midnight #0`** and **`Cardano #0`** accounts. Because Collateral is specific to Cardano Plutus smart contracts, it lives inside your **`Cardano #0`** account menu rather than the main settings screen.

1. Open **Lace** and press the **purple round Lace orb button** in the bottom-center navigation bar, then tap **Accounts**.
2. Inside **Account Center**, tap **`Cardano #0`** (under `Lace Wallet #0`).
3. Tap **Collateral** (*"Add or remove collateral for legacy DApps on Cardano"*), enter your Lace spending password, and confirm to dedicate **`5 tADA`** as your active collateral UTXO.

### 📸 Lace Wallet Collateral Step-by-Step Preview

| 1. Press Purple Lace Orb → Tap `Accounts` | 2. In Account Center → Select `Cardano #0` | 3. Tap `Collateral` & Set `5 tADA` |
| :---: | :---: | :---: |
| ![Lace Purple Orb Accounts](docs/screenshots/01-lace-purple-orb-accounts.png) | ![Lace Select Cardano Account](docs/screenshots/02-lace-select-cardano-account.png) | ![Lace Cardano Collateral](docs/screenshots/03-lace-cardano-collateral.png) |

---

## ⚙️ 8. Installation & Environment Configuration

### Step 8.1: Clone & Install Packages
```bash
git clone https://github.com/CoinCeylon/Vangora.git noctispass
cd noctispass
npm install
```

### Step 8.2: Create `.env.local`
Create a `.env.local` file in the project root (`noctispass/.env.local`) and paste your Lace `addr_test1...` address into `NEXT_PUBLIC_ORGANIZER_ADDRESS`:

```env
# Network & No-Sync Cardano Provider (No API key needed)
NEXT_PUBLIC_NETWORK=preprod
NEXT_PUBLIC_KOIOS_URL=https://preprod.koios.rest/api/v1

# Compiled Plutus V3 Smart Contract Addresses (Cardano Preprod)
NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS=addr_test1wru7exl2em3j03l0zpzqqgt9vsx6zehmjwfaytllu9gne6qxanrau
NEXT_PUBLIC_CARDANO_POLICY_ID=<YOUR_GENERATED_POLICY_ID>

# Your Lace Preprod Wallet Address (Receives Primary Sales & Secondary Royalties)
NEXT_PUBLIC_ORGANIZER_ADDRESS=addr_test1q...your_lace_address_here #paste the Cardano receive address here

# Midnight Network Endpoints (Auto-falls back locally if Docker is offline)
NEXT_PUBLIC_PROOF_SERVER_URL=http://localhost:6300 
NEXT_PUBLIC_MIDNIGHT_INDEXER_URL=https://indexer.preprod.midnight.network/api/v0
NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL=wss://indexer.preprod.midnight.network/api/v0/ws
NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS=c551aa44ed883bd49f5af5fb6282829cf2563373cb3e45fe3cab01118f706cc8
```

*(Note: `NEXT_PUBLIC_CARDANO_POLICY_ID` is derived from your `NEXT_PUBLIC_ORGANIZER_ADDRESS` and the compiled `ticket_market` script hash `f9ec9beacee327c7ef1044002165640da166fb9393d22fffe1513ce8` in `contracts/cardano/plutus.json`.)*

---

## 🚀 9. Running the Application

### ⚡ Option A: Without Syncing (Fast No-Sync Mode )

Starts in seconds on most machines with no Docker overhead.

> **⚠️ What Works & What Does Not:**
> * **No Midnight gateway features work in this mode.** It does **not** connect to the external Midnight Proof Server (`:6300`) or live Midnight Preprod gateway.
> * All **Cardano Preprod** features (minting CIP-68 tickets, buying passes, capped P2P resale, and `BurnExpired` deposit recovery) run live via Koios + Lace, while `/gate` QR verification and replay blocking run locally through `fast-relayer.mjs`.

1. **Terminal 1 — Start the No-Sync Midnight Fast Relayer (`:8787`):**
   ```bash
   node contracts/midnight/scripts/fast-relayer.mjs
   ```
   *(On Windows / WSL 1, run `node.exe contracts/midnight/scripts/fast-relayer.mjs`.)*

2. **Terminal 2 — Start the NoctisPass Web App (`:3000`):**
   ```bash
   npm run dev
   ```
   *(On Windows / WSL 1, run `node.exe ./node_modules/next/dist/bin/next dev -p 3000`.)*

3. Open **`http://localhost:3000`** in Chrome/Brave with your Lace Preprod extension unlocked.

---

### 🐳 Option B: With Syncing (Full Docker Proof Server + Fast Relayer — Everything Works Recomend for Complete testing)

Use this mode when you have **Docker Desktop** running and want **all features working end-to-end**—including Cardano Preprod smart contracts, hardware-level ZK circuit proving (`:6300`), and live Midnight Preprod gateway verification (`/gate`) powered by **Docker + Fast Relayer**.

> **Prerequisite:** Make sure you have copied `.env.example` to `.env.local` (with `NEXT_PUBLIC_PROOF_SERVER_URL=http://localhost:6300`, your `NEXT_PUBLIC_ORGANIZER_ADDRESS`, and your derived `NEXT_PUBLIC_CARDANO_POLICY_ID`).


#### 🐋 Don't Have Docker Installed Yet?


* **Want to install Docker Desktop on Windows 10/11 (for Option B)?** Follow these steps (see video walkthrough: [How to install Docker on Windows 11](http://www.youtube.com/watch?v=qQtyMqj-9_A)):
  1. **Download:** Visit [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/) and download **Docker Desktop for Windows — AMD64** (for Intel/AMD processors).
  2. **Install with WSL 2:** Run the downloaded `.exe` installer, keep the **per-user installation** option checked, select **WSL 2** as the backend engine (instead of the beta Docker VM option), and click **OK**.
  3. **Start the Engine:** After unpacking completes, click **Close**, open **Docker Desktop** from the Start menu, accept the service agreement, and click **Skip** on the sign-in screen so the Docker engine starts locally.
  4. **Verify Installation:** Open PowerShell or Command Prompt and run:
     ```bash
     docker --version
     docker run hello-world
     ```
     *(Once you see `Hello from Docker!`, Docker is ready—proceed to Step 1 below to start the Midnight Proof Server container.)*
     

1. **Open Docker Desktop** and wait until the Docker engine status shows **Running**.
2. **Terminal 1 — Start the Midnight Proof Server container (`:6300`) using the root `docker-compose.yml`:**
   ```bash
   docker compose up -d
   ```
   *(First-time startup pulls the `midnightnetwork/proof-server:latest` image and initializes ZK proving parameters—allow ~20–30 seconds before testing the health endpoint.)*
3. **Confirm the Proof Server is responding:**
   ```bash
   curl http://127.0.0.1:6300/health
   ```
   *(On Windows PowerShell, run `curl.exe -i http://127.0.0.1:6300/health`.)*
4. **Terminal 2 — Start the Midnight Fast Relayer (`:8787`):**
   ```bash
   node contracts/midnight/scripts/fast-relayer.mjs
   ```
   *(On Windows / WSL 1, run `node.exe contracts/midnight/scripts/fast-relayer.mjs`.)*
5. **Terminal 3 — Start the Next.js frontend (`:3000`):**
   ```bash
   npm run dev
   ```
   *(On Windows / WSL 1, run `node.exe ./node_modules/next/dist/bin/next dev -p 3000`.)*
6. **Open `http://localhost:3000`** with Lace Preprod unlocked. NoctisPass connects to your Docker Midnight Proof Server (`:6300`), Fast Relayer (`:8787`), and live Midnight Preprod gateway so every feature works together.

#### 🛠️ Useful Docker Commands

| Action | Command |
| :--- | :--- |
| **Check container status** | `docker compose ps` |
| **View live Proof Server logs** | `docker compose logs -f` |
| **Stop container when finished** | `docker compose stop` |
| **Stop & remove container** | `docker compose down` |

---


## 🧭 10. Complete Step-by-Step User Walkthrough

You can walk through the entire ticket lifecycle using **one Lace Preprod wallet** (during minting, your organizer wallet is also authorized as the default gate operator so you can demo every role without switching wallets).

### Step 1: Connect Wallet & Inspect Your Role (`/portal`)
1. Click **Connect Wallet** in the top navigation bar (or click **Role Hub** on the bottom-right floating pill to open **`http://localhost:3000/portal`**).
2. Approve the connection request in **Lace**.
3. Use the floating **`"View As"` Pill** (`Fan` | `Organizer` | `Gate`) at the bottom-right of any page to switch perspectives in one click.

### Step 2: Create an Event & Mint a CIP-68 Ticket Pair (`/organizer`)
1. Switch the `"View As"` pill to **Organizer** and open **`/organizer`**.
2. Fill in your event rules:
  - **Event Identifier:** e.g., `COLOMBO_SUNSET_2026`
  - **Base Price (`tADA`):** e.g., `25`
  - **Max Resale Markup (`0–25%`):** e.g., `10` (locks an on-chain resale ceiling of `27.5 tADA`)
  - **Organizer Royalty (`%`):** e.g., `5` (`500 bps`)
  - **Midnight ZK Requirements:** Toggle **18+ Age Proof** or **University Student (`-50%`)**.
3. Click **Mint CIP-68 Ticket on Preprod** and sign in Lace.
4. Wait ~20 seconds for Cardano Preprod confirmation:
  - The `(100)` Reference NFT + `2.5 tADA` locks inside `addr_test1wru7...` (shown in the **Live `ticket_market` Script UTXOs** table on the right).
  - The `(222)` User NFT lands in your wallet.

### Step 3: Buy a Ticket from the Marketplace with a ZK Proof (`/`)
1. Switch the `"View As"` pill to **Fan** and open **`/`** (**Marketplace**).
2. Select an event card and pick a restricted tier:
  - **18+ VIP Deck:** Enter a qualifying birth year (e.g., `2002`).
  - **University Student (`-50%`):** Enter a student ID (e.g., `RUSL_23_042`).
3. Click **Buy with ZK Privacy**. NoctisPass generates your zero-knowledge eligibility witness locally in the browser without exposing raw personal data on-chain, then opens Lace to sign the purchase.

### Step 4: Display Rotating Gate QR & Resell P2P Under Caps (`/my-tickets`)
1. Open **`/my-tickets`** (**Fan Ticket Vault**).
2. **Venue Entry QR:** Click **Show 15s Rotating Gate QR**. The QR payload updates every **15 seconds** so screenshots expire quickly. Click **Copy QR Payload** (or **Sign Bucket with Lace (CIP-8)**) for gate entry.
3. **Anti-Scalping P2P Resale:** Enter a buyer's `addr_test1...` address and a resale price:
  - Entering a price **above** the `Max Resale Cap` (e.g., `50 tADA` on a `27.5 tADA` cap) is blocked by both the UI and the Plutus V3 validator.
  - Entering a valid price (e.g., `27 tADA`) and clicking **Resell Ticket On-Chain** atomically sends `5%` royalty to the organizer, `95%` to you, and transfers the `(222)` NFT to the buyer.

### Step 5: Verify Entry & Block Replay Attacks at the Gate (`/gate`)
1. Switch the `"View As"` pill to **Gate** and open **`/gate`** (**Venue Gate Scanner**).
2. Scan the rotating QR code with your camera or paste the copied QR payload into the input box.
3. Click **Verify Ticket & Burn Gate Nullifier** and sign in Lace:
  - **First Scan:** Midnight burns the single-use nullifier and Cardano updates the `(100)` Reference UTXO datum to `is_used = True` (`MarkUsed`). The scanner shows **ACCESS GRANTED — ZK VERIFIED**.
  - **Second Scan (Replay Test):** Submit the same QR payload again—NoctisPass immediately blocks it with **ENTRY DENIED — ALREADY SCANNED / INVALID**.

### Step 6: Burn Expired Tickets & Reclaim 2.5 tADA Deposits (`/organizer`)
1. Return to **`/organizer`** and click **Refresh Script UTXOs**.
2. Tickets scanned at the gate now show **`USED`** in the status column.
3. Click **Burn & Reclaim** on a used or expired ticket and sign in Lace:
  - Both `ticket_market.spend` (`BurnExpired`) and `ticket_policy.mint` (`BurnTicketPair`) execute atomically.
  - The `(100)` Reference NFT is burned (`-1`), and the locked **`2.5 tADA`** deposit returns directly to your Organizer Lace wallet.

### 📸 NoctisPass Application Walkthrough Preview

| 1. Marketplace & Live CIP-68 Passes (`/`) | 2. Organizer Studio: Mint & Burn Reclaim (`/organizer`) |
| :---: | :---: |
| ![Marketplace ZK Events](docs/screenshots/04-marketplace-zk-events.png) | ![Organizer Mint and Burn](docs/screenshots/05-organizer-mint-and-burn.png) |

| 3. On-Chain Anti-Scalping Price Cap Enforcer (`/my-tickets`) | 4. 15-Second Rotating Anti-Screenshot QR (`/my-tickets`) |
| :---: | :---: |
| ![Anti-Scalping Cap Enforcer](docs/screenshots/06-my-tickets-anti-scalping-cap.png) | ![15s Rotating Gate QR](docs/screenshots/07-my-tickets-rotating-qr.png) |

| 5. Gate Scanner: ZK & MarkUsed Verified (`/gate`) | 6. Gate Scanner: Replay Attack Blocked (`/gate`) |
| :---: | :---: |
| ![Gate Access Granted](docs/screenshots/08-gate-scanner-access-granted.png) | ![Gate Replay Denied](docs/screenshots/09-gate-scanner-replay-denied.png) |

---

## 💸 11. How Money Moves On-Chain (Financial Flow)

Network transaction fees shown below are approximate Cardano Preprod estimates and vary slightly with script execution steps.

| Lifecycle Stage | Who Pays | Who Receives & Amount | Smart Contract Enforcement |
| :--- | :--- | :--- | :--- |
| **1. Primary Sale / Mint** (`/` & `/organizer`) | **Ticket Buyer** | • **Organizer (`organizer_pkh`):** Full primary ticket price<br>• **`ticket_market` Contract (`addr_test1wru7...`):** `2.5 tADA` min-UTXO deposit locked with `(100)` Reference NFT<br>• **Buyer:** Receives `(222)` User NFT + `2.0 tADA` min-UTXO<br>• **Cardano Network:** ~`0.2–0.5 tADA` tx fee | `ticket_policy.ak` |
| **2. Secondary P2P Resale** (`/my-tickets`) | **Second-Hand Buyer** | • **Organizer (`organizer_pkh`):** Automated royalty (`resale_price × royalty_bps / 10000`)<br>• **Seller:** Net resale payout (`resale_price − royalty`)<br>• **Second-Hand Buyer:** Receives `(222)` User NFT + `2.0 tADA` min-UTXO<br>• **Cardano Network:** ~`0.3–0.6 tADA` tx fee | `ticket_market.ak` (`ResellTicket`) |
| **3. Gate Check-In** (`/gate`) | **Gate Operator** | • **Cardano Network:** ~`0.2–0.4 tADA` tx fee to mark `is_used = True`<br>• **Midnight Relayer:** Covers ZK nullifier burn gaslessly | `ticket_market.ak` (`MarkUsed`) + Midnight ZK |
| **4. Post-Event Burn** (`/organizer`) | **Organizer** | • **Organizer (`organizer_pkh`):** Reclaims the **`2.5 tADA`** locked deposit (minus ~`0.2–0.4 tADA` tx fee) | `ticket_market.ak` (`BurnExpired`) |

---

## 🩹 12. Troubleshooting

- **⚠️ `Lace wallet has no collateral UTXO configured`:**
  Open Lace → press the **purple round Lace orb button** → **Accounts** → **`Cardano #0`** → **Collateral** → set **`5 tADA`** (requires at least `10 tADA` in your Preprod wallet).
- **🔄 Changes to `.env.local` do not take effect:**
  Next.js reads `NEXT_PUBLIC_*` environment variables at startup. Stop the dev server (`Ctrl + C`) and restart `npm run dev`.
- **🧹 Stale browser cache after updating UI components:**
  Press **`Ctrl + Shift + R`** (hard refresh) or open Chrome DevTools (`F12`) → **Application** → **Service Workers** → **Unregister**.
- **🪟 Windows / WSL 1 `npx` or IPv6 connection issues:**
  Run `node.exe` directly instead of `npx` (for example, `node.exe contracts/midnight/scripts/fast-relayer.mjs` and `node.exe ./node_modules/next/dist/bin/next dev -p 3000`).

---

## 🌱 Viability & Sustainability

### 💼 Sustainable Revenue & Adoption Model
- **Low-Fee Primary Ticketing Protocol:** NoctisPass can operate with a transparent `1%–2%` protocol fee on primary ticket sales—substantially lower than traditional Web2 ticketing platforms that charge `15%–30%` in hidden buyer fees—making adoption immediately attractive to independent promoters, university event committees, and concert venues.
- **Automated Secondary-Market Ecosystem Split:** While secondary resale royalties flow directly to event organizers via `royalty_bps`, an optional protocol micro-split can fund ongoing infrastructure and relayer operations without introducing middleman custody.
- **White-Label SDK & API Integration:** Existing regional ticketing platforms and campus event portals can integrate NoctisPass's CIP-68 anti-scalping validators and Midnight ZK age/student verification modules via API without rebuilding their user interfaces from scratch.

### 🔄 Long-Term Technical & Economic Sustainability
- **Self-Cleaning Ledger Economics (`BurnExpired`):** Locking `2.5 tADA` per `(100)` Reference UTXO during the active event lifecycle and refunding it upon post-event burn aligns Cardano's min-UTXO deposit rules with long-term ledger hygiene—organizers recover their capital while fans permanently keep their `(222)` collectible NFTs.
- **Scalable Hybrid Architecture:** Separating high-value financial settlement (Cardano) from fast, gasless gate check-ins (Midnight Relayer) ensures venue turnstiles remain responsive even under peak stadium or festival entry loads.
- **Seamless Path to Mainnet:** Built on production **Cardano Plutus V3 / CIP-68** standards and **Midnight Ledger 9**, NoctisPass is designed to transition from Preprod to Mainnet through environment configuration updates—enabling real-world deployment across concerts, sports fixtures, conferences, and university festivals.



