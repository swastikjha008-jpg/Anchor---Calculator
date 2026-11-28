# anchor-calculator

A tiny on-chain calculator for Solana, written with [Anchor](https://www.anchor-lang.com/).
Each wallet gets its own calculator account (a PDA), and can run three instructions on it.

| Instruction | Arguments       | What it does                                   |
| ----------- | --------------- | ---------------------------------------------- |
| `init`      | –               | Creates your calculator account, result = `0`  |
| `add`       | `amount: u64`   | `result = result + amount`                     |
| `double`    | –               | `result = result * 2`                          |

- Math is **checked**: overflow returns the `Overflow` error instead of wrapping.
- The calculator PDA is derived from `["calculator", authority]`, so only the wallet
  that created it can modify it.

## Account layout

```rust
pub struct Calculator {
    pub authority: Pubkey, // owner wallet
    pub result: u64,       // current value
    pub bump: u8,          // PDA bump
}
```

## Requirements

- Rust (stable), Solana CLI, Anchor CLI `0.31.1`, Node.js + Yarn

## Setup

```bash
yarn install
anchor keys sync   # generates your own program id and updates lib.rs + Anchor.toml
anchor build
```

> The program id in this repo is a placeholder. Run `anchor keys sync` once so it
> matches the keypair in `target/deploy/`, otherwise deploys will fail with `DeclaredProgramIdMismatch`.

## Test

```bash
cargo test    # Rust unit tests for the math (no validator needed)
anchor test   # TypeScript integration tests on a local validator
```

## Deploy to devnet

```bash
solana config set --url devnet
solana airdrop 2
anchor deploy --provider.cluster devnet
```

## License

MIT
