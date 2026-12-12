use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/primitive/bytearray
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{AssetName, PolicyId, Value, lovelace_of}
use cardano/transaction.{InlineDatum, Output}

pub const cip68_reference_prefix: ByteArray = #"000643b0"
pub const cip68_user_prefix: ByteArray = #"000de140"

pub type TicketDatum {
  event_id: ByteArray,
  tier_name: ByteArray,
  original_price_lovelace: Int,
  max_resale_price_lovelace: Int,
  royalty_bps: Int,
  organizer_pkh: VerificationKeyHash,
  gate_operator_pkh: VerificationKeyHash,
  is_used: Bool,
  midnight_commitment: ByteArray,
}

pub type MarketRedeemer {
  BuyPrimary
  ResellTicket { resale_price_lovelace: Int }
  MarkUsed
  BurnExpired
}

pub fn has_signer(signatories: List<VerificationKeyHash>, pkh: VerificationKeyHash) -> Bool {
  list.has(signatories, pkh)
}

pub fn lovelace_paid_to_pkh(outputs: List<Output>, pkh: VerificationKeyHash) -> Int {
  list.foldl(
    outputs,
    0,
    fn(out, acc) {
      when out.address.payment_credential is {
        VerificationKey(out_pkh) ->
          if out_pkh == pkh {
            acc + lovelace_of(out.value)
          } else {
            acc
          }
        _ -> acc
      }
    },
  )
}

pub fn calculate_royalty(resale_price_lovelace: Int, royalty_bps: Int) -> Int {
  resale_price_lovelace * royalty_bps / 10000
}

pub fn is_valid_cip68_pair(ref_name: AssetName, user_name: AssetName) -> Bool {
  let ref_prefix = bytearray.take(ref_name, 4)
  let user_prefix = bytearray.take(user_name, 4)
  let ref_suffix = bytearray.drop(ref_name, 4)
  let user_suffix = bytearray.drop(user_name, 4)
  ref_prefix == cip68_reference_prefix && user_prefix == cip68_user_prefix && ref_suffix == user_suffix && bytearray.length(
    ref_suffix,
  ) > 0
}

pub fn find_policy_tokens(value: Value, policy_id: PolicyId) -> List<(AssetName, Int)> {
  dict.to_pairs(assets.tokens(value, policy_id))
    |> list.map(fn(pair) { (pair.1st, pair.2nd) })
}

pub fn extract_ticket_datum(output: Output) -> Option<TicketDatum> {
  when output.datum is {
    InlineDatum(raw_data) -> {
      expect datum: TicketDatum = raw_data
      Some(datum)
    }
    _ -> None
  }
}

pub fn is_script_address(address: Address, script_hash: ByteArray) -> Bool {
  when address.payment_credential is {
    Script(hash) -> hash == script_hash
    _ -> False
  }
}
