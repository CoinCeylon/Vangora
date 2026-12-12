<p align="center">
  <img src="docs/screenshots/noctispass-logo.png" alt="NoctisPass Logo" width="220" />
</p>

# 🌙 NoctisPass — Privacy-Preserving Anti-Scalping Ticketing on Cardano & Midnight

[![Cardano Preprod](https://img.shields.io/badge/Cardano-Preprod%20Plutus%20V3-0033AD?logo=cardano&logoColor=white)](https://preprod.cexplorer.io)
[![Midnight Network](https://img.shields.io/badge/Midnight-Ledger%209%20ZK%20Proofs-6D28D9)](https://docs.midnight.network)
[![CIP-68 Standard](https://img.shields.io/badge/Token%20Standard-CIP--68%20(100)%20%2B%20(222)-10B981)](https://cips.cardano.org/cip/CIP-68)
[![Next.js 15](https://img.shields.io/badge/Frontend-Next.js%2015%20%2B%20TypeScript-09090B?logo=nextdotjs)](https://nextjs.org)

**NoctisPass** is a dual-chain Web3 event ticketing platform built on **Cardano (Plutus V3 + CIP-68)** and **Midnight Network (Zero-Knowledge Proofs)**. It enforces resale price ceilings on-chain, automates secondary-market organizer royalties, prevents static QR screenshot sharing at venue entrances, and verifies attendee eligibility (such as **18+ VIP access** or **University Student discounts**) without exposing personal identity data on-chain.

---

## 📑 Table of Contents

1. [✨ Why NoctisPass Is Unique (Business & Engineering Value)](#-1-why-noctispass-is-unique-business--engineering-value)
2. [🛠️ Tech Stack & Architecture](#️-2-tech-stack--architecture)
3. [🎭 System Roles & Navigation](#-3-system-roles--navigation)
4. [⚡ Setup Modes: Without Syncing (Best) vs. With Syncing (Docker)](#-4-setup-modes-without-syncing-best-vs-with-syncing-docker)
5. [🔗 Prerequisites, APIs & Explorer Links](#-5-prerequisites-apis--explorer-links)
6. [👛 Beginner's Guide: Lace Wallet, Free tADA & Collateral](#-6-beginners-guide-lace-wallet-free-tada--collateral)
7. [⚙️ Installation & Environment Configuration](#️-7-installation--environment-configuration)
8. [🚀 Running the Application](#-8-running-the-application)
9. [🧭 Complete Step-by-Step User Walkthrough](#-9-complete-step-by-step-user-walkthrough)
10. [📸 Annotated Application Walkthrough Screenshots](#-10-annotated-application-walkthrough-screenshots)
11. [💸 How Money Moves On-Chain (Financial Flow)](#-11-how-money-moves-on-chain-financial-flow)
12. [🩹 Troubleshooting](#-12-troubleshooting)

---

## ✨ 1. Why NoctisPass Is Unique (Business & Engineering Value)

Traditional Web2 ticketing platforms—and basic NFT ticket apps—suffer from four recurring issues: scalper bots buying out supply and reselling at extreme markups, event organizers earning nothing from secondary resales, static QR codes being screenshotted and shared, and invasive KYC forms that expose customer data. NoctisPass solves all four at the smart-contract level:

* 🛡️ **On-Chain Anti-Scalping Price Ceilings (`ResellTicket`):**
  Every ticket is minted as an atomic **CIP-68 token pair**—a `(222)` User NFT held by the fan and a `(100)` Reference NFT locked inside the `ticket_market` Plutus V3 smart contract (`addr_test1wru7...`). The organizer sets a strict maximum resale markup (`0%` to `25%`) at mint time. Any transaction attempting to resell a ticket above `max_resale_price_lovelace` is rejected on-chain by the Cardano validator.
* 💰 **Automated Secondary-Market Royalties (`royalty_bps`):**
  When a fan resells a ticket peer-to-peer, the smart contract automatically splits the payment in a single atomic transaction: the organizer's royalty percentage (`royalty_bps`) goes straight to `organizer_pkh`, and the net balance goes directly to the seller—with no middleman platform holding funds.
* 🔐 **Zero-Knowledge Tier Eligibility (Privacy-First):**
  Fans unlock restricted tiers—such as **18+ VIP Deck** (`birthYear <= 2008`) or **University Student (`-50%` discount)**—by generating a **Midnight Zero-Knowledge Proof** locally in their browser. Only a cryptographic commitment hash is stored on-chain; names, birth years, and student IDs stay private in the user's browser.
* ⏱️ **Anti-Screenshot 15-Second Rotating QR + Nullifier Burn (`/gate`):**
  Tickets in `/my-tickets` display a live QR code that rotates every **15 seconds**. At the venue entrance, the Gate Scanner burns the ticket's single-use Midnight ZK `nullifierHex` and updates the Cardano `(100)` Reference datum to `is_used = True` (`MarkUsed`). Reusing an old screenshot or scanning the same pass twice triggers an immediate **ENTRY DENIED** replay block.
* 🔥 **Post-Event Treasury Recovery (`BurnExpired`):**
  On Cardano, each `(100)` Reference UTXO locks **`2.5 tADA`** inside the smart contract as a minimum-UTXO deposit. Once an event ends or tickets are used, the organizer can click **Burn & Reclaim** in `/organizer` to permanently burn the `(100)` Reference NFT and refund the **`2.5 tADA` deposit** back into their wallet—while the fan keeps their `(222)` NFT as a collectible digital souvenir.
* 🪪 **Passwordless Smart Wallet Detection + `"View As"` Pill (`/portal`):**
  NoctisPass replaces Web2 email/password sign-up walls with cryptographic wallet identity. Your connected CIP-30 wallet (`Lace`) proves on-chain authority (`organizer_pkh`, `gate_operator_pkh`, or `(222)` ticket ownership), while a non-blocking floating **`"View As"` pill** lets evaluators switch between **Fan**, **Organizer**, and **Gate** perspectives in one click.

---

## 🛠️ 2. Tech Stack & Architecture

| Layer | Technologies Used | Purpose in NoctisPass |
| :--- | :--- | :--- |
| **🎨 Frontend & UX** | **Next.js 15** (App Router), **React**, **TypeScript**, **Tailwind CSS**, **Lucide Icons**, **PWA Service Worker** | Responsive dark-mode UI, client-side QR generator/scanner, and non-blocking `RoleViewPill` persona switcher. |
| **⛓️ Cardano Smart Contracts** | **Aiken**, **Plutus V3**, **CIP-68 Token Standard** | `ticket_policy.ak` (minting/burning `(100)` + `(222)` pairs) and `ticket_market.ak` (`BuyPrimary`, `ResellTicket`, `MarkUsed`, `BurnExpired`). |
| **🔌 Cardano SDK & Data** | **MeshSDK (`@meshsdk/core`)**, **CIP-30 Wallet API (`Lace`)**, **Koios Preprod REST API** | Builds and signs Plutus V3 transactions in-browser and queries live UTXOs/protocol parameters without running a local Cardano node. |
| **🌑 Midnight Privacy Layer** | **Midnight Network (Ledger 9)**, **ZK Eligibility Circuits**, **Midnight Proof Server (`:6300`)** | Proves 18+ age and student eligibility locally via zero-knowledge witnesses and blocks double-entry via `spentNullifiers`. |
| **⚡ Relayer & Runtime** | **Node.js (v20/v22)**, **`fast-relayer.mjs` (`:8787`)**, **Docker & Docker Compose** | Supports instant no-sync local execution or full Dockerized Midnight proof generation and gateway verification. |

---

## 🎭 3. System Roles & Navigation

| Role / Persona | Route | On-Chain Authority | Core Capabilities |
| :--- | :--- | :--- | :--- |
| **🎟️ Customer / Fan (Buyer)** | `/` (**Marketplace**) | Buyer Lace Wallet + Midnight ZK Proof | Browses upcoming events, proves 18+ or student eligibility privately via ZK witness, and mints/buys CIP-68 passes. |
| **📲 Customer / Fan (Holder)** | `/my-tickets` (**Ticket Vault**) | Holder of CIP-68 `(222)` User NFT | Displays 15-second rotating gate QR codes and resells tickets P2P strictly within the on-chain price cap. |
| **🏛️ Event Organizer (Admin)** | `/organizer` (**Organizer Studio**) | `organizer_pkh` in `TicketDatum` | Configures supply, base price, resale cap (`0%–25%`), and royalty `%`; mints CIP-68 pairs; monitors script UTXOs; burns expired passes to reclaim `2.5 tADA`. |
| **🚧 Venue Gate Operator** | `/gate` (**Gate Scanner**) | `gate_operator_pkh` + Midnight Relayer | Scans rotating QR codes at the door, burns single-use ZK nullifiers, and updates Cardano `(100)` UTXOs to `is_used = True`. |
| **🧭 Identity & Demo Router** | `/portal` (**Role Hub**) | CIP-30 Wallet Inspection | Auto-detects connected wallet roles and provides a one-click **"View As"** switcher (`Fan` / `Organizer` / `Gate`). |

---

## ⚡ 4. Setup Modes: Without Syncing (Best) vs. With Syncing (Docker)

| Feature / Aspect | ⚡ Option A: Without Syncing (No-Sync Mode — **Best & Recommended**) | 🐳 Option B: With Syncing (Full Docker Stack) |
| :--- | :--- | :--- |
| **Best For** | Laptops, rapid testing, hackathons, and single-wallet live demos | Production-grade ZK circuit proving and live Midnight gateway verification |
| **Blockchain Sync Time** | **No local sync** (queries Cardano Preprod live via Koios API proxy) | **Several minutes to hours** depending on Midnight node/proof server sync |
| **Docker Required?** | **No** — runs using Node.js only | **Yes** — requires Docker Desktop (`4+ GB` RAM allocated) |
| **Cardano Minting, Buying, P2P Resale & `BurnExpired`** | **Live on Cardano Preprod** | **Live on Cardano Preprod** |
| **Gate Scanner (`/gate`) & Midnight ZK Checks** | **Testable locally** via `fast-relayer.mjs` (`:8787`) or built-in local commitment & `.spent-nullifiers.json` replay tracking (**does not run** the external Midnight Proof Server or live Midnight gateway checker) | Runs the full **Midnight Proof Server (`:6300`)** + **Midnight Gateway Relayer (`:8787`)** for hardware-level ZK proof generation and live Midnight Preprod gateway checks |

---

## 🔗 5. Prerequisites, APIs & Explorer Links

* **Node.js (v20 or v22 LTS):** [https://nodejs.org/](https://nodejs.org/)
* **Lace Wallet Browser Extension (Chrome / Brave / Edge):** [https://www.lace.io/](https://www.lace.io/)
* **Docker Desktop (Only needed for Option B — Full Midnight Proof Server & Gateway):** [https://www.docker.com/products/docker-desktop/](https://www.docker.com/products/docker-desktop/)
* **🚰 Cardano Preprod Testnet Faucet (Free tADA):** [https://docs.cardano.org/cardano-testnets/tools/faucet/](https://docs.cardano.org/cardano-testnets/tools/faucet/)
* **📡 Koios Preprod REST API (No-Sync Cardano Provider):** `https://preprod.koios.rest/api/v1` (proxied locally via `/api/koios` — **no API key required**)
* **🔍 Cardano Preprod Block Explorer (Cexplorer):** [https://preprod.cexplorer.io](https://preprod.cexplorer.io)
* **🌑 Midnight Preprod Indexer API:** `https://indexer.preprod.midnight.network/api/v0`

---

## 👛 6. Beginner's Guide: Lace Wallet, Free tADA & Collateral

1. **Install Lace & Switch to Preprod:** Install [Lace Wallet](https://www.lace.io/), create your wallet, open **Settings → Network**, and select **`Preprod`**. Copy your `addr_test1...` address from **Receive**.
2. **Claim Free tADA:** Paste your `addr_test1...` address into the [Cardano Preprod Faucet](https://docs.cardano.org/cardano-testnets/tools/faucet/) and request **`10,000 tADA`**.
3. **Set Up Wallet Collateral (Mandatory for Smart Contracts):**
   * Open **Lace → Settings → Collateral**.
   * Enter your spending password and click **Set Collateral** to dedicate a **`5 tADA`** collateral UTXO.

---

## ⚙️ 7. Installation & Environment Configuration

```bash
git clone <your-repo-url> noctispass
cd noctispass
npm install
```

Create `.env.local` in the project root:

```env
NEXT_PUBLIC_NETWORK=preprod
NEXT_PUBLIC_KOIOS_URL=https://preprod.koios.rest/api/v1
NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS=addr_test1wru7exl2em3j03l0zpzqqgt9vsx6zehmjwfaytllu9gne6qxanrau
NEXT_PUBLIC_CARDANO_POLICY_ID=<YOUR_GENERATED_POLICY_ID>
NEXT_PUBLIC_ORGANIZER_ADDRESS=addr_test1q...your_lace_address_here
NEXT_PUBLIC_PROOF_SERVER_URL=http://localhost:6300
NEXT_PUBLIC_MIDNIGHT_INDEXER_URL=https://indexer.preprod.midnight.network/api/v0
NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL=wss://indexer.preprod.midnight.network/api/v0/ws
NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS=
```

---

## 🚀 8. Running the Application

### ⚡ Option A: Without Syncing (Fast No-Sync Mode — Recommended)
1. **Terminal 1:** `node scripts/fast-relayer.mjs` *(Windows/WSL 1: `node.exe scripts/fast-relayer.mjs`)*
2. **Terminal 2:** `npm run dev` *(Windows/WSL 1: `node.exe ./node_modules/next/dist/bin/next dev -p 3000`)*
3. Open **`http://localhost:3000`** with Lace Preprod unlocked.

### 🐳 Option B: With Syncing (Full Docker Midnight Proof Server & Gateway)
1. Start Docker containers: `docker compose up -d`
2. Verify proof server: `curl http://localhost:6300/health`
3. Start frontend: `npm run dev` and open **`http://localhost:3000`**.

---

## 🧭 9. Complete Step-by-Step User Walkthrough

1. **Connect Wallet & Switch Roles (`/portal`):** Click **Connect Wallet** in the navbar or use the bottom-right **`"View As"` pill** (`Fan` | `Organizer` | `Gate`).
2. **Mint CIP-68 Ticket Pair (`/organizer`):** Configure event ID, base price, max resale markup (`0–25%`), royalty `%`, and Midnight ZK requirements, then click **Mint CIP-68 Ticket on Preprod**.
3. **Buy with Midnight ZK Privacy (`/`):** Select an event tier (`18+ VIP Deck` or `Student -50%`), generate your local ZK eligibility proof, and sign in Lace.
4. **15s Rotating Gate QR & Anti-Scalping Resale (`/my-tickets`):** Open your ticket's 15-second rotating QR pass or test peer-to-peer resale under the on-chain price ceiling.
5. **Gate Verification & Replay Block (`/gate`):** Scan or paste the QR payload to burn the single-use Midnight nullifier and set `is_used = True` on Cardano (`ACCESS GRANTED`), then rescan to verify replay blocking (`ENTRY DENIED`).
6. **Burn Expired Tickets & Reclaim 2.5 tADA (`/organizer`):** Click **Burn & Reclaim** on a used or expired script UTXO to execute `BurnExpired` and refund the locked `2.5 tADA` deposit to your wallet.

---

## 📸 10. Annotated Application Walkthrough Screenshots

| 1. Marketplace & Live CIP-68 Reference Passes (`/`) | 2. Organizer Studio: Mint & Burn Reclaim (`/organizer`) |
| :---: | :---: |
| ![Marketplace ZK Events](docs/screenshots/01-marketplace-zk-events.png) | ![Organizer Mint and Burn](docs/screenshots/02-organizer-mint-and-burn.png) |

| 3. On-Chain Anti-Scalping Price Cap Enforcer (`/my-tickets`) | 4. 15-Second Rotating Anti-Screenshot Gate QR (`/my-tickets`) |
| :---: | :---: |
| ![Anti-Scalping Cap Enforcer](docs/screenshots/03-my-tickets-anti-scalping-cap.png) | ![15s Rotating Gate QR](docs/screenshots/04-my-tickets-rotating-qr.png) |

| 5. Gate Scanner: ZK & Cardano MarkUsed Verified (`/gate`) | 6. Gate Scanner: Duplicate / Screenshot Replay Blocked (`/gate`) |
| :---: | :---: |
| ![Gate Access Granted](docs/screenshots/05-gate-scanner-access-granted.png) | ![Gate Replay Denied](docs/screenshots/06-gate-scanner-replay-denied.png) |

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

* **⚠️ `Lace wallet has no collateral UTXO configured`:** Open Lace → **Settings → Collateral → Set Collateral** (`5 tADA`).
* **🔄 Changes to `.env.local` do not take effect:** Stop the dev server (`Ctrl + C`) and restart `npm run dev`.
* **🧹 Stale browser cache after updating UI components:** Press **`Ctrl + Shift + R`** or unregister the localhost Service Worker in Chrome DevTools (`F12` → **Application → Service Workers**).
* **🪟 Windows / WSL 1 `npx` or IPv6 connection issues:** Run `node.exe` directly (`node.exe scripts/fast-relayer.mjs` and `node.exe ./node_modules/next/dist/bin/next dev -p 3000`).
