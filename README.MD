<div align="center">
<p align="center">
  <img src="docs/screenshots/noctispass-logo.png" alt="NoctisPass Logo" width="220" />
</p>
</div>

---

<div align="center">

# NoctisPass — Dual-Chain Anti-Scalping & Zero-Knowledge Event Ticketing Protocol


[![Cardano Preprod](https://img.shields.io/badge/Cardano-Preprod%20%7C%20Plutus%20V3-0033AD?style=for-the-badge&logo=cardano&logoColor=white)](https://preprod.cexplorer.io/)
[![Aiken Smart Contracts](https://img.shields.io/badge/Aiken-CIP--68%20Dynamic%20NFTs-7C3AED?style=for-the-badge)](https://aiken-lang.org/)
[![Midnight Preprod](https://img.shields.io/badge/Midnight-Preprod%20%7C%20Compact%20ZK-111827?style=for-the-badge)](https://midnight.network/)
[![Next.js App Router](https://img.shields.io/badge/Next.js-App%20Router%20%2B%20MeshSDK-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)

</div>

---

**NoctisPass** is a decentralized, privacy-preserving event ticketing protocol that eliminates predatory bot scalping, secondary-market royalty evasion, QR screenshot counterfeiting, and attendee identity leaks by uniting **Cardano Plutus V3 (CIP-68)** smart contracts with **Midnight Zero-Knowledge (Compact)** circuits.

> **Core Innovation:** Financial rules (resale price ceilings, automatic organizer royalties, and on-chain ticket state) are enforced publicly on **Cardano UTXOs**, while sensitive attendee attributes (18+ age verification, university student discounts, and single-use entry nullifiers) are proven privately in zero knowledge on **Midnight** without exposing National Identity Card (NIC) numbers, birth dates, or student registration IDs.

---

## Table of Contents

1. [Why NoctisPass? (Problem & Dual-Chain Solution)](#1-why-noctispass-problem--dual-chain-solution)
2. [System Architecture](#2-system-architecture)
3. [End-to-End Cryptographic Lifecycle](#3-end-to-end-cryptographic-lifecycle)
4. [Smart Contract Deep Dive (Cardano Aiken & Midnight Compact)](#4-smart-contract-deep-dive-cardano-aiken--midnight-compact)
5. [Deployed Preprod Contracts & Event Catalog](#5-deployed-preprod-contracts--event-catalog)
6. [Repository Structure](#6-repository-structure)
7. [Prerequisites & Testnet Wallet Setup](#7-prerequisites--testnet-wallet-setup)
8. [Step-by-Step Installation & Configuration](#8-step-by-step-installation--configuration)
9. [Running the Full Stack](#9-running-the-full-stack)
10. [Judge & Evaluator Walkthrough (5-Minute Verification Script)](#10-judge--evaluator-walkthrough-5-minute-verification-script)
11. [Security & Attack Prevention Matrix](#11-security--attack-prevention-matrix)
12. [Troubleshooting & WSL2 Networking Reference](#12-troubleshooting--wsl2-networking-reference)

---
