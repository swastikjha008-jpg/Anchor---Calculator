import * as anchor from "@coral-xyz/anchor";
import { Program, BN, AnchorError } from "@coral-xyz/anchor";
import { assert } from "chai";
import { AnchorCalculator } from "../target/types/anchor_calculator";

const { Keypair, LAMPORTS_PER_SOL, PublicKey } = anchor.web3;
type Keypair = anchor.web3.Keypair;
type PublicKey = anchor.web3.PublicKey;

const U64_MAX = new BN("18446744073709551615");

describe("anchor-calculator", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace
    .anchorCalculator as Program<AnchorCalculator>;

  // Every test uses its own funded wallet, so tests don't depend on each other.
  async function newUser(): Promise<Keypair> {
    const user = Keypair.generate();
    const sig = await provider.connection.requestAirdrop(
      user.publicKey,
      2 * LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(sig, "confirmed");
    return user;
  }

  function calculatorPda(authority: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("calculator"), authority.toBuffer()],
      program.programId
    )[0];
  }

  async function initFor(user: Keypair): Promise<PublicKey> {
    const calculator = calculatorPda(user.publicKey);
    await program.methods
      .init()
      .accountsPartial({ calculator, authority: user.publicKey })
      .signers([user])
      .rpc();
    return calculator;
  }

  async function resultOf(calculator: PublicKey): Promise<string> {
    const account = await program.account.calculator.fetch(calculator);
    return account.result.toString();
  }

  async function expectAnchorError(promise: Promise<unknown>, code: string) {
    try {
      await promise;
    } catch (err) {
      assert.instanceOf(err, AnchorError, `expected AnchorError, got: ${err}`);
      assert.equal((err as AnchorError).error.errorCode.code, code);
      return;
    }
    assert.fail(`expected the transaction to fail with ${code}`);
  }

  describe("init", () => {
    it("creates a calculator with result 0 owned by the signer", async () => {
      const user = await newUser();
      const calculator = await initFor(user);

      const account = await program.account.calculator.fetch(calculator);
      assert.equal(account.result.toString(), "0");
      assert.isTrue(account.authority.equals(user.publicKey));
    });

    it("fails when the same authority initializes twice", async () => {
      const user = await newUser();
      await initFor(user);

      let failed = false;
      try {
        await initFor(user);
      } catch (_err) {
        failed = true;
      }
      assert.isTrue(failed, "second init should fail");
    });

    it("gives each wallet its own independent calculator", async () => {
      const alice = await newUser();
      const bob = await newUser();
      const aliceCalc = await initFor(alice);
      const bobCalc = await initFor(bob);

      await program.methods
        .add(new BN(10))
        .accountsPartial({ calculator: aliceCalc, authority: alice.publicKey })
        .signers([alice])
        .rpc();

      assert.equal(await resultOf(aliceCalc), "10");
      assert.equal(await resultOf(bobCalc), "0");
    });
  });

  describe("add", () => {
    it("adds an amount to the result", async () => {
      const user = await newUser();
      const calculator = await initFor(user);

      await program.methods
        .add(new BN(5))
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      assert.equal(await resultOf(calculator), "5");

      await program.methods
        .add(new BN(37))
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      assert.equal(await resultOf(calculator), "42");
    });

    it("adding 0 leaves the result unchanged", async () => {
      const user = await newUser();
      const calculator = await initFor(user);

      await program.methods
        .add(new BN(7))
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      await program.methods
        .add(new BN(0))
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      assert.equal(await resultOf(calculator), "7");
    });

    it("fails with Overflow instead of wrapping around", async () => {
      const user = await newUser();
      const calculator = await initFor(user);

      await program.methods
        .add(U64_MAX)
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      assert.equal(await resultOf(calculator), U64_MAX.toString());

      await expectAnchorError(
        program.methods
          .add(new BN(1))
          .accountsPartial({ calculator, authority: user.publicKey })
          .signers([user])
          .rpc(),
        "Overflow"
      );
      // The failed transaction must not change the stored value.
      assert.equal(await resultOf(calculator), U64_MAX.toString());
    });

    it("rejects a different wallet using someone else's calculator", async () => {
      const owner = await newUser();
      const attacker = await newUser();
      const calculator = await initFor(owner);

      await expectAnchorError(
        program.methods
          .add(new BN(1))
          .accountsPartial({ calculator, authority: attacker.publicKey })
          .signers([attacker])
          .rpc(),
        "ConstraintSeeds"
      );
      assert.equal(await resultOf(calculator), "0");
    });
  });

  describe("double", () => {
    it("doubles the result", async () => {
      const user = await newUser();
      const calculator = await initFor(user);

      await program.methods
        .add(new BN(21))
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      await program.methods
        .double()
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      assert.equal(await resultOf(calculator), "42");

      await program.methods
        .double()
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      assert.equal(await resultOf(calculator), "84");
    });

    it("doubling 0 stays 0", async () => {
      const user = await newUser();
      const calculator = await initFor(user);

      await program.methods
        .double()
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();
      assert.equal(await resultOf(calculator), "0");
    });

    it("fails with Overflow instead of wrapping around", async () => {
      const user = await newUser();
      const calculator = await initFor(user);

      // u64::MAX / 2 + 1 doubled does not fit in a u64.
      await program.methods
        .add(U64_MAX.div(new BN(2)).add(new BN(1)))
        .accountsPartial({ calculator, authority: user.publicKey })
        .signers([user])
        .rpc();

      await expectAnchorError(
        program.methods
          .double()
          .accountsPartial({ calculator, authority: user.publicKey })
          .signers([user])
          .rpc(),
        "Overflow"
      );
    });

    it("rejects a different wallet using someone else's calculator", async () => {
      const owner = await newUser();
      const attacker = await newUser();
      const calculator = await initFor(owner);

      await expectAnchorError(
        program.methods
          .double()
          .accountsPartial({ calculator, authority: attacker.publicKey })
          .signers([attacker])
          .rpc(),
        "ConstraintSeeds"
      );
    });
  });
});
