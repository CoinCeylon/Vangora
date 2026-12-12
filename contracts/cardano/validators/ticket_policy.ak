use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/primitive/bytearray
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{PolicyId, from_asset}
use cardano/transaction.{InlineDatum, NoDatum, Output, Transaction, placeholder}
use noctis/types.{
  TicketDatum, cip68_reference_prefix, cip68_user_prefix, extract_ticket_datum,
  find_policy_tokens, has_signer, is_script_address, is_valid_cip68_pair,
}

pub type MintRedeemer {
  MintTicketPair
  BurnTicketPair
}

validator ticket_policy(
  organizer_pkh: VerificationKeyHash,
  market_script_hash: ByteArray,
) {
  mint(redeemer: MintRedeemer, policy_id: PolicyId, self: Transaction) {
    when redeemer is {
      MintTicketPair -> {
        let signed_by_organizer = has_signer(self.extra_signatories, organizer_pkh)
        let minted_pairs = find_policy_tokens(self.mint, policy_id)

        expect [first_pair, second_pair] = minted_pairs
        let (ref_name, ref_qty, user_name, user_qty) =
          if bytearray.take(first_pair.1st, 4) == cip68_reference_prefix {
            (first_pair.1st, first_pair.2nd, second_pair.1st, second_pair.2nd)
          } else {
            (second_pair.1st, second_pair.2nd, first_pair.1st, first_pair.2nd)
          }

        let valid_quantities = ref_qty == 1 && user_qty == 1
        let valid_pair_names = is_valid_cip68_pair(ref_name, user_name)

        let ref_outputs =
          list.filter(
            self.outputs,
            fn(out) {
              is_script_address(out.address, market_script_hash) && assets.quantity_of(
                out.value,
                policy_id,
                ref_name,
              ) == 1
            },
          )

        expect [ref_out] = ref_outputs
        expect Some(datum) = extract_ticket_datum(ref_out)

        let valid_datum =
          datum.is_used == False && datum.original_price_lovelace > 0 && datum.max_resale_price_lovelace >= datum.original_price_lovelace && datum.royalty_bps >= 0 && datum.royalty_bps <= 2500 && datum.organizer_pkh == organizer_pkh && bytearray.length(
            datum.midnight_commitment,
          ) == 32

        let user_sent_to_wallet =
          list.any(
            self.outputs,
            fn(out) {
              !is_script_address(out.address, market_script_hash) && assets.quantity_of(
                out.value,
                policy_id,
                user_name,
              ) == 1
            },
          )

        signed_by_organizer && valid_quantities && valid_pair_names && valid_datum && user_sent_to_wallet
      }

      BurnTicketPair -> {
        let signed_by_organizer = has_signer(self.extra_signatories, organizer_pkh)
        let minted_pairs = find_policy_tokens(self.mint, policy_id)
        let all_burned =
          list.all(minted_pairs, fn(pair) { pair.2nd < 0 }) && !list.is_empty(
            minted_pairs,
          )
        signed_by_organizer && all_burned
      }
    }
  }

  else(_) {
    fail
  }
}

const test_organizer: VerificationKeyHash =
  #"11111111111111111111111111111111111111111111111111111111"
const test_gate_op: VerificationKeyHash =
  #"22222222222222222222222222222222222222222222222222222222"
const test_buyer: VerificationKeyHash =
  #"33333333333333333333333333333333333333333333333333333333"
const test_market_hash: ByteArray =
  #"44444444444444444444444444444444444444444444444444444444"
const test_policy_id: PolicyId =
  #"55555555555555555555555555555555555555555555555555555555"
const test_commitment: ByteArray =
  #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

test valid_cip68_mint_succeeds() {
  let ref_name = bytearray.concat(cip68_reference_prefix, "NOCTIS_001")
  let user_name = bytearray.concat(cip68_user_prefix, "NOCTIS_001")
  let datum =
    TicketDatum {
      event_id: "COLOMBO_SUNSET_2026",
      tier_name: "GENERAL",
      original_price_lovelace: 25_000_000,
      max_resale_price_lovelace: 27_500_000,
      royalty_bps: 500,
      organizer_pkh: test_organizer,
      gate_operator_pkh: test_gate_op,
      is_used: False,
      midnight_commitment: test_commitment,
    }
  let market_addr = Address(Script(test_market_hash), None)
  let buyer_addr = Address(VerificationKey(test_buyer), None)

  let tx =
    Transaction {
      ..placeholder,
      extra_signatories: [test_organizer],
      mint: assets.merge(
        from_asset(test_policy_id, ref_name, 1),
        from_asset(test_policy_id, user_name, 1),
      ),
      outputs: [
        Output {
          address: market_addr,
          value: assets.merge(
            assets.from_lovelace(2_000_000),
            from_asset(test_policy_id, ref_name, 1),
          ),
          datum: InlineDatum(datum),
          reference_script: None,
        },
        Output {
          address: buyer_addr,
          value: assets.merge(
            assets.from_lovelace(2_000_000),
            from_asset(test_policy_id, user_name, 1),
          ),
          datum: NoDatum,
          reference_script: None,
        },
      ],
    }

  ticket_policy.mint(test_organizer, test_market_hash, MintTicketPair, test_policy_id, tx)
}
