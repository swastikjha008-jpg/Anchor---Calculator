<div align="center">

# 🧮 Anchor Calculator

**A tiny on-chain calculator for Solana, built with Anchor.**
Every wallet gets its own calculator account and can `init`, `add` and `double` on it.

![Solana](https://img.shields.io/badge/Solana-9945FF?style=for-the-badge&logo=solana&logoColor=white)
![Anchor](https://img.shields.io/badge/Anchor-0.31.1-512BD4?style=for-the-badge)
![Rust](https://img.shields.io/badge/Rust-000000?style=for-the-badge&logo=rust&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

</div>

---

## ✨ Overview

`anchor-calculator` is a beginner-friendly Solana program that shows how a simple piece of state
(a number) is stored, updated and protected on-chain using the **Anchor framework**.

- 🔐 **Owner-only**: the calculator is a PDA derived from the owner's wallet, so nobody else can modify it
- 🛡️ **Overflow-safe**: all math is checked and returns an `Overflow` error instead of wrapping around
- 🧪 **Tested**: Rust unit tests plus TypeScript integration tests

---

## 🧰 Tech Stack

| Layer                | Technology                                      |
| -------------------- | ----------------------------------------------- |
| Blockchain           | [Solana](https://solana.com/)                   |
| Smart contract       | Rust + [Anchor](https://www.anchor-lang.com/) `0.31.1` |
| Client / tests       | TypeScript, `@coral-xyz/anchor`                 |
| Test framework       | Mocha + Chai (`ts-mocha`)                       |
| Package manager      | Yarn                                            |
| Formatting           | Prettier                                        |
| Local environment    | `solana-test-validator` (via `anchor test`)     |

---

## ⚙️ Instructions

| Instruction | Arguments      | What it does                                  | Fails when                  |
| ----------- | -------------- | --------------------------------------------- | --------------------------- |
| `init`      | none           | Creates your calculator account, result = `0` | Account already exists      |
| `add`       | `amount: u64`  | `result = result + amount`                    | `Overflow` or wrong signer  |
| `double`    | none           | `result = result * 2`                         | `Overflow` or wrong signer  |

### 📦 Account layout

```rust
#[account]
pub struct Calculator {
    pub authority: Pubkey, // 32 bytes - owner wallet
    pub result: u64,       //  8 bytes - current value
    pub bump: u8,          //  1 byte  - PDA bump
}
// Total space = 8 (discriminator) + 41 = 49 bytes
```

The account address is a PDA derived from:

```
seeds = ["calculator", authority_pubkey]
```

### ❌ Errors

| Code   | Name       | Meaning                          |
| ------ | ---------- | -------------------------------- |
| `6000` | `Overflow` | The result does not fit in a u64 |

---

## 🔄 How a call flows

```mermaid
sequenceDiagram
    autonumber
    participant U as 👤 User wallet
    participant C as 📜 Calculator program
    participant A as 🗄️ Calculator PDA

    U->>C: init()
    C->>A: create PDA ["calculator", wallet], result = 0
    U->>C: add(5)
    C->>A: verify seeds + signer, then result = 0 + 5
    U->>C: double()
    C->>A: verify seeds + signer, then result = 5 * 2
    A-->>U: result = 10
```

---

## ⚔️ Native Solana program vs Anchor

The same calculator can be written as a **native** program (raw `solana_program`) or with **Anchor**.
Anchor removes most of the manual, error-prone work.

```mermaid
flowchart LR
    subgraph N["🛠️ Native program (manual)"]
        direction TB
        N1["entrypoint! + process_instruction"] --> N2["Manually deserialize instruction_data<br/>(Borsh enum: Init, Add, Double)"]
        N2 --> N3["Manually iterate accounts"]
        N3 --> N4["Manually check is_signer, owner, seeds"]
        N4 --> N5["Manually deserialize account data"]
        N5 --> N6["match instruction => update state"]
        N6 --> N7["Manually serialize back into account"]
    end

    subgraph A["⚓ Anchor program (declarative)"]
        direction TB
        A1["#[program] mod with one fn per instruction"] --> A2["Instruction args auto-parsed"]
        A2 --> A3["#[derive(Accounts)] struct<br/>lists every account"]
        A3 --> A4["Constraints: signer, seeds, bump,<br/>init, mut checked automatically"]
        A4 --> A5["Account&lt;Calculator&gt; auto deserialized"]
        A5 --> A6["Write just the business logic"]
        A6 --> A7["Auto serialized on exit"]
    end

    N ~~~ A
```

### 📊 Side-by-side

| Concern                  | Native Solana                          | Anchor                                   |
| ------------------------ | -------------------------------------- | ---------------------------------------- |
| Entry point              | `entrypoint!(process_instruction)`     | `#[program]` module                      |
| Instruction decoding     | Hand-written Borsh enum + `match`      | Each instruction is a normal function    |
| Account parsing          | `next_account_info(&mut iter)`         | `#[derive(Accounts)]` struct             |
| Signer / owner checks    | Manual `if !is_signer { return Err }`  | `Signer<'info>`, constraints             |
| PDA validation           | Manual `find_program_address` + compare | `seeds = [...], bump`                   |
| Account creation         | Manual CPI to System Program           | `#[account(init, payer, space)]`         |
| (De)serialization        | `try_from_slice` + `serialize`         | Automatic                                |
| Discriminator            | None (you must add your own)           | Automatic 8-byte discriminator           |
| Errors                   | `ProgramError` codes                   | `#[error_code]` with messages            |
| Client SDK               | Hand-built instructions                | Auto-generated IDL + TS client           |

### 🔍 Same logic, two styles

**Native**

```rust
let mut iter = accounts.iter();
let data_account = next_account_info(&mut iter)?;
if !data_account.is_signer {
    return Err(ProgramError::MissingRequiredSignature);
}
let mut state = CounterState::try_from_slice(&data_account.data.borrow())?;
match instruction {
    Instruction::Double => state.count = state.count.saturating_mul(2),
    // ...
}
state.serialize(&mut *data_account.data.borrow_mut())?;
```

**Anchor (this project)**

```rust
pub fn double(ctx: Context<Update>) -> Result<()> {
    let calculator = &mut ctx.accounts.calculator;
    calculator.result = calculator.checked_double()?;
    Ok(())
}
```

---

## 📁 Project structure

```
anchor-calculator/
├── Anchor.toml                      # Anchor workspace config
├── Cargo.toml                       # Rust workspace
├── package.json                     # JS/TS dependencies and scripts
├── programs/
│   └── anchor-calculator/
│       ├── Cargo.toml
│       └── src/lib.rs               # The smart contract + Rust unit tests
├── tests/
│   └── anchor-calculator.ts         # TypeScript integration tests
└── migrations/
    └── deploy.ts
```

---

## 🚀 Getting started

### Requirements

- Rust (stable)
- Solana CLI
- Anchor CLI `0.31.1` (install with `avm install 0.31.1 && avm use 0.31.1`)
- Node.js and Yarn

> 💡 On Windows, use **WSL (Ubuntu)**.

### Setup

```bash
git clone https://github.com/swastikjha008-jpg/anchor-calculator.git
cd anchor-calculator

yarn install
anchor keys sync   # generates your own program id and updates lib.rs + Anchor.toml
anchor build
```

> ⚠️ Run `anchor keys sync` once. Otherwise deploys fail with `DeclaredProgramIdMismatch`.

---

## 🧪 Testing

```bash
cargo test    # Rust unit tests for the math (no validator needed)
anchor test   # TypeScript integration tests on a local validator
```

**Integration tests cover (11):**

- ✅ `init` creates a calculator with result `0` owned by the signer
- ✅ `init` twice for the same wallet fails
- ✅ Each wallet gets its own independent calculator
- ✅ `add` accumulates correctly, and adding `0` changes nothing
- ✅ `add` overflow returns `Overflow` and leaves the value untouched
- ✅ `double` doubles correctly, and doubling `0` stays `0`
- ✅ `double` overflow returns `Overflow`
- ✅ Another wallet cannot `add` or `double` someone else's calculator

---

## 🌐 Deploy to Devnet

```bash
solana config set --url devnet
solana airdrop 2
anchor build
anchor deploy --provider.cluster devnet
---

## 👨‍💻 Author

**Swastik Jha** · [@swastikjha008-jpg](https://github.com/swastikjha008-jpg)

## 📄 License

Released under the [MIT License](LICENSE).

<div align="center">

⭐ If this helped you learn Anchor, consider giving the repo a star!

</div>
