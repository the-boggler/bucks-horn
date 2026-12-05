#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <gmp.h>

int main(int argc, char **argv) {
    if (argc != 2 || argv[1][0] < '1' || argv[1][0] > '9') return 2;
    char *end;
    errno = 0;
    unsigned long p = strtoul(argv[1], &end, 10);
    if (errno || *end || p < 2 || p > 140000000UL) return 2;
    mpz_t n;
    mpz_init(n);
    mpz_setbit(n, p);
    mpz_sub_ui(n, n, 1);
    int ok = mpz_out_str(stdout, 10, n) != 0 && putchar('\n') != EOF && fflush(stdout) != EOF;
    mpz_clear(n);
    return ok ? 0 : 1;
}
