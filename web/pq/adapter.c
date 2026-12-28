// Thin adapter for Blood slices. The Blood exports check all lengths before FFI.
#include "mlkem_native.h"
#include "mldsa_native.h"

#define DSA(name) PQCP_MLDSA_NATIVE_MLDSA65_##name
#define KEM(name) PQCP_MLKEM_NATIVE_MLKEM768_##name
_Static_assert(MLDSA_PUBLICKEYBYTES(65) == 1952 && MLDSA_BYTES(65) == 3309 &&
               MLDSA_SEEDBYTES == 32 && MLDSA_RNDBYTES == 32 &&
               MLKEM_CIPHERTEXTBYTES(768) == 1088 && MLKEM_PUBLICKEYBYTES(768) == 1184 && MLKEM_BYTES == 32 &&
               MLKEM_SYMBYTES == 32, "update Blood ABI");

static void erase(volatile uint8_t *p, size_t n) {
    while (n--) *p++ = 0;
}

#define IN(x) const uint8_t *x, size_t x##_len
#define OUT(x) uint8_t *x, size_t x##_len

int native_public(IN(seed), OUT(pk)) {
    uint8_t sk[MLDSA_SECRETKEYBYTES(65)];
    int rc = DSA(keypair_internal)(pk, sk, seed);
    erase(sk, sizeof sk);
    return rc;
}

int native_sign(IN(seed), IN(msg), IN(rnd), OUT(sig)) {
    uint8_t pk[MLDSA_PUBLICKEYBYTES(65)], sk[MLDSA_SECRETKEYBYTES(65)];
    // FIPS 204 pure ML-DSA with an empty context, as in the original tickets.
    const uint8_t prefix[] = {0, 0};
    int rc = DSA(keypair_internal)(pk, sk, seed);
    if (!rc) rc = DSA(signature_internal)(sig, msg, msg_len, prefix, sizeof prefix, rnd, sk, 0);
    erase(sk, sizeof sk);
    return rc;
}

int native_verify(IN(pk), IN(msg), IN(sig)) {
    return DSA(verify)(sig, msg, msg_len, NULL, 0, pk);
}

int native_kem_public(IN(seed), OUT(pk)) {
    uint8_t sk[MLKEM_SECRETKEYBYTES(768)];
    int rc = KEM(keypair_derand)(pk, sk, seed);
    erase(sk, sizeof sk);
    return rc;
}

// Fails for a public key that is not reduced (FIPS 203, section 7.2).
int native_encap(IN(pk), IN(rnd), OUT(ct), OUT(shared)) {
    return KEM(enc_derand)(ct, shared, pk, rnd);
}

int native_decap(IN(seed), IN(ct), OUT(shared)) {
    uint8_t pk[MLKEM_PUBLICKEYBYTES(768)], sk[MLKEM_SECRETKEYBYTES(768)];
    int rc = KEM(keypair_derand)(pk, sk, seed);
    if (!rc) rc = KEM(dec)(shared, ct, sk);
    erase(sk, sizeof sk);
    return rc;
}
