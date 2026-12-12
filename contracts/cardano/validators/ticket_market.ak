use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/primitive/bytearray
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{AssetName, PolicyId, from_asset}
use cardano/transaction.{InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder}
use noctis/types.{
  BurnExpired, BuyPrimary, MarketRedeemer, MarkUsed, ResellTicket, TicketDatum,
  calculate_royalty, cip68_reference_prefix, cip68_user_prefix,
  extract_ticket_datum, has_signer, lovelace_paid_to_pkh,
}

fn find_own_input(inputs: List<Input>, utxo_ref: OutputReference) -> Input {
  expect Some(own_input) =
    list.find(inputs, fn(input) { input.output_reference == utxo_ref })
  own_input
}

fn find_reference_token(output: Output) -> (PolicyId, AssetName) {
  let flattened = assets.flatten(output.value)
  expect Some((policy_id, asset_name, qty)) =
    list.find(
      flattened,
      fn(item) {
        let (_, name, q) = item
        q == 1 && bytearray.take(name, 4) == cip68_reference_prefix
      },
    )
  expect qty == 1
  (policy_id, asset_name)
}

fn find_continuing_ref_output(
  outputs: List<Output>,
  script_address: Address,
  policy_id: PolicyId,
  ref_name: AssetName,
) -> Output {
  expect Some(out) =
    list.find(
      outputs,
      fn(output) {
        output.address == script_address && assets.quantity_of(
          output.value,
          policy_id,
          ref_name,
        ) == 1
      },
    )
  out
}

validator ticket_market {
  spend(
    datum_opt: Option<TicketDatum>,
    redeemer: MarketRedeemer,
    utxo_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(datum) = datum_opt
    let own_input = find_own_input(self.inputs, utxo_ref)
    let script_address = own_input.output.address
    let (policy_id, ref_name) = find_reference_token(own_input.output)
    let suffix = bytearray.drop(ref_name, 4)
    let user_name = bytearray.concat(cip68_user_prefix, suffix)

    when redeemer is {
      BuyPrimary -> {
        let continuing_out =
          find_continuing_ref_output(self.outputs, script_address, policy_id, ref_name)
        expect Some(next_datum) = extract_ticket_datum(continuing_out)
        let paid_organizer =
          lovelace_paid_to_pkh(self.outputs, datum.organizer_pkh) >= datum.original_price_lovelace
        datum.is_used == False && next_datum == datum && paid_organizer
      }

      ResellTicket { resale_price_lovelace } -> {
        let unused = datum.is_used == False
        let within_price_cap =
          resale_price_lovelace > 0 && resale_price_lovelace <= datum.max_resale_price_lovelace
        let royalty_amount =
          calculate_royalty(resale_price_lovelace, datum.royalty_bps)
        let paid_royalty =
          lovelace_paid_to_pkh(self.outputs, datum.organizer_pkh) >= royalty_amount

        expect Some(seller_input) =
          list.find(
            self.inputs,
            fn(inp) { assets.quantity_of(inp.output.value, policy_id, user_name) == 1 },
          )
        expect VerificationKey(seller_pkh) =
          seller_input.output.address.payment_credential
        let seller_expected = resale_price_lovelace - royalty_amount
        let paid_seller =
          lovelace_paid_to_pkh(self.outputs, seller_pkh) >= seller_expected

        let continuing_out =
          find_continuing_ref_output(self.outputs, script_address, policy_id, ref_name)
        expect Some(next_datum) = extract_ticket_datum(continuing_out)
        let datum_unchanged = next_datum == datum

        let user_nft_transferred =
          list.any(
            self.outputs,
            fn(out) {
              out.address != script_address && assets.quantity_of(
                out.value,
                policy_id,
                user_name,
              ) == 1
            },
          )

        unused && within_price_cap && paid_royalty && paid_seller && datum_unchanged && user_nft_transferred
      }

      MarkUsed -> {
        let signed_by_gate = has_signer(self.extra_signatories, datum.gate_operator_pkh)
        let was_unused = datum.is_used == False
        let continuing_out =
          find_continuing_ref_output(self.outputs, script_address, policy_id, ref_name)
        expect Some(next_datum) = extract_ticket_datum(continuing_out)
        let expected_used_datum = TicketDatum { ..datum, is_used: True }
        signed_by_gate && was_unused && next_datum == expected_used_datum
      }

      BurnExpired -> {
        let signed_by_organizer = has_signer(self.extra_signatories, datum.organizer_pkh)
        let burned_ref = assets.quantity_of(self.mint, policy_id, ref_name) == -1
        signed_by_organizer && burned_ref
      }
    }
  }

  else(_) {
    fail
  }
}

const test_organizer: VerificationKeyHash = #"11111111111111111111111111111111111111111111111111111111"
const test_gate_op: VerificationKeyHash = #"22222222222222222222222222222222222222222222222222222222"
const test_seller: VerificationKeyHash = #"33333333333333333333333333333333333333333333333333333333"
const test_buyer: VerificationKeyHash = #"66666666666666666666666666666666666666666666666666666666"
const test_market_hash: ByteArray = #"44444444444444444444444444444444444444444444444444444444"
const test_policy_id: PolicyId = #"55555555555555555555555555555555555555555555555555555555"
const test_commitment: ByteArray = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

fn sample_datum(is_used: Bool) -> TicketDatum {
  TicketDatum {
    event_id: "COLOMBO_SUNSET_2026",
    tier_name: "GENERAL",
    original_price_lovelace: 20_000_000,
    max_resale_price_lovelace: 22_000_000,
    royalty_bps: 500,
    organizer_pkh: test_organizer,
    gate_operator_pkh: test_gate_op,
    is_used,
    midnight_commitment: test_commitment,
  }
}

fn build_resale_tx(resale_price: Int, royalty_paid: Int, seller_paid: Int) -> (OutputReference, Transaction) {
  let ref_name = bytearray.concat(cip68_reference_prefix, "NOCTIS_001")
  let user_name = bytearray.concat(cip68_user_prefix, "NOCTIS_001")
  let script_addr = Address(Script(test_market_hash), None)
  let seller_addr = Address(VerificationKey(test_seller), None)
  let buyer_addr = Address(VerificationKey(test_buyer), None)
  let organizer_addr = Address(VerificationKey(test_organizer), None)
  let datum = sample_datum(False)
  let script_ref = OutputReference { transaction_id: #"01", output_index: 0 }
  let seller_ref = OutputReference { transaction_id: #"02", output_index: 0 }

  let tx =
    Transaction {
      ..placeholder,
      inputs: [
        Input {
          output_reference: script_ref,
          output: Output {
            address: script_addr,
            value: assets.merge(assets.from_lovelace(2_000_000), from_asset(test_policy_id, ref_name, 1)),
            datum: InlineDatum(datum),
            reference_script: None,
          },
        },
        Input {
          output_reference: seller_ref,
          output: Output {
            address: seller_addr,
            value: assets.merge(assets.from_lovelace(2_000_000), from_asset(test_policy_id, user_name, 1)),
            datum: NoDatum,
            reference_script: None,
          },
        },
      ],
      outputs: [
        Output {
          address: script_addr,
          value: assets.merge(assets.from_lovelace(2_000_000), from_asset(test_policy_id, ref_name, 1)),
          datum: InlineDatum(datum),
          reference_script: None,
        },
        Output {
          address: buyer_addr,
          value: assets.merge(assets.from_lovelace(2_000_000), from_asset(test_policy_id, user_name, 1)),
          datum: NoDatum,
          reference_script: None,
        },
        Output { address: organizer_addr, value: assets.from_lovelace(royalty_paid), datum: NoDatum, reference_script: None },
        Output { address: seller_addr, value: assets.from_lovelace(seller_paid), datum: NoDatum, reference_script: None },
      ],
    }

  (script_ref, tx)
}

test valid_capped_resale_with_royalty_succeeds() {
  let (script_ref, tx) = build_resale_tx(22_000_000, 1_100_000, 20_900_000)
  ticket_market.spend(Some(sample_datum(False)), ResellTicket { resale_price_lovelace: 22_000_000 }, script_ref, tx)
}

test scalper_resale_exceeding_price_cap_fails() fail {
  let (script_ref, tx) = build_resale_tx(40_000_000, 2_000_000, 38_000_000)
  ticket_market.spend(Some(sample_datum(False)), ResellTicket { resale_price_lovelace: 40_000_000 }, script_ref, tx)
}

test resale_missing_organizer_royalty_fails() fail {
  let (script_ref, tx) = build_resale_tx(22_000_000, 0, 22_000_000)
  ticket_market.spend(Some(sample_datum(False)), ResellTicket { resale_price_lovelace: 22_000_000 }, script_ref, tx)
}

test valid_mark_used_gate_checkin_succeeds() {
  let ref_name = bytearray.concat(cip68_reference_prefix, "NOCTIS_001")
  let script_addr = Address(Script(test_market_hash), None)
  let input_datum = sample_datum(False)
  let output_datum = sample_datum(True)
  let script_ref = OutputReference { transaction_id: #"09", output_index: 0 }

  let tx =
    Transaction {
      ..placeholder,
      extra_signatories: [test_gate_op],
      inputs: [
        Input {
          output_reference: script_ref,
          output: Output {
            address: script_addr,
            value: assets.merge(assets.from_lovelace(2_000_000), from_asset(test_policy_id, ref_name, 1)),
            datum: InlineDatum(input_datum),
            reference_script: None,
          },
        },
      ],
      outputs: [
        Output {
          address: script_addr,
          value: assets.merge(assets.from_lovelace(2_000_000), from_asset(test_policy_id, ref_name, 1)),
          datum: InlineDatum(output_datum),
          reference_script: None,
        },
      ],
    }

  ticket_market.spend(Some(input_datum), MarkUsed, script_ref, tx)
}
