use anchor_lang::prelude::*;

declare_id!("8auU5u6pAv3yfYZV8yZcZ5oQUxWvmffW1yW943p5NXsM");

/// Seed used to derive each authority's calculator PDA.
pub const CALCULATOR_SEED: &[u8] = b"calculator";

#[program]
pub mod anchor_calculator {
    use super::*;

    /// Creates the calculator account for the signer and sets the result to 0.
    pub fn init(ctx: Context<Init>) -> Result<()> {
        let calculator = &mut ctx.accounts.calculator;
        calculator.authority = ctx.accounts.authority.key();
        calculator.result = 0;
        calculator.bump = ctx.bumps.calculator;
        msg!("Calculator initialized, result = {}", calculator.result);
        Ok(())
    }

    /// Adds `amount` to the stored result. Fails on overflow.
    pub fn add(ctx: Context<Update>, amount: u64) -> Result<()> {
        let calculator = &mut ctx.accounts.calculator;
        calculator.result = calculator.checked_add(amount)?;
        msg!("Added {}, result = {}", amount, calculator.result);
        Ok(())
    }

    /// Doubles the stored result. Fails on overflow.
    pub fn double(ctx: Context<Update>) -> Result<()> {
        let calculator = &mut ctx.accounts.calculator;
        calculator.result = calculator.checked_double()?;
        msg!("Doubled, result = {}", calculator.result);
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Init<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + Calculator::INIT_SPACE,
        seeds = [CALCULATOR_SEED, authority.key().as_ref()],
        bump
    )]
    pub calculator: Account<'info, Calculator>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Update<'info> {
    #[account(
        mut,
        seeds = [CALCULATOR_SEED, authority.key().as_ref()],
        bump = calculator.bump
    )]
    pub calculator: Account<'info, Calculator>,
    pub authority: Signer<'info>,
}

#[account]
#[derive(InitSpace)]
pub struct Calculator {
    /// Wallet that owns this calculator (also part of the PDA seeds).
    pub authority: Pubkey,
    /// Current value.
    pub result: u64,
    /// PDA bump.
    pub bump: u8,
}

impl Calculator {
    pub fn checked_add(&self, amount: u64) -> Result<u64> {
        self.result
            .checked_add(amount)
            .ok_or_else(|| error!(CalculatorError::Overflow))
    }

    pub fn checked_double(&self) -> Result<u64> {
        self.result
            .checked_mul(2)
            .ok_or_else(|| error!(CalculatorError::Overflow))
    }
}

#[error_code]
pub enum CalculatorError {
    #[msg("Arithmetic overflow")]
    Overflow,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn calc(result: u64) -> Calculator {
        Calculator {
            authority: Pubkey::default(),
            result,
            bump: 255,
        }
    }

    #[test]
    fn add_works() {
        assert_eq!(calc(0).checked_add(5).unwrap(), 5);
        assert_eq!(calc(10).checked_add(32).unwrap(), 42);
    }

    #[test]
    fn add_overflow_errors() {
        assert!(calc(u64::MAX).checked_add(1).is_err());
    }

    #[test]
    fn add_to_max_is_ok() {
        assert_eq!(calc(u64::MAX - 1).checked_add(1).unwrap(), u64::MAX);
    }

    #[test]
    fn double_works() {
        assert_eq!(calc(0).checked_double().unwrap(), 0);
        assert_eq!(calc(21).checked_double().unwrap(), 42);
    }

    #[test]
    fn double_overflow_errors() {
        assert!(calc(u64::MAX / 2 + 1).checked_double().is_err());
        assert_eq!(calc(u64::MAX / 2).checked_double().unwrap(), u64::MAX - 1);
    }

    #[test]
    fn space_is_correct() {
        // 32 (authority) + 8 (result) + 1 (bump)
        assert_eq!(Calculator::INIT_SPACE, 41);
    }
}
