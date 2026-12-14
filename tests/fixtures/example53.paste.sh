: '== 1. Workdir =================================='
mkdir -p ruleforge && cd ruleforge

(
set -euo pipefail

: '== 2. words.list (2 words) ====================='
cat > words.list <<'RF_EOF'
bella
london
RF_EOF

: '== 3. case.rule (5 rules) ======================'
cat > case.rule <<'RF_EOF'
:
c
c sa@
c so0
c sa@ so0
RF_EOF

: '== 4. suffix.rule (6 rules) ===================='
cat > suffix.rule <<'RF_EOF'
:
$!
$2 $0 $2 $3
$2 $0 $2 $3 $!
$2 $0 $2 $4
$2 $0 $2 $4 $!
RF_EOF

: '== 5. Generate candidates ======================'
hashcat words.list -r case.rule -r suffix.rule --stdout < /dev/null | LC_ALL=C sort -u > mut.list
wc -l mut.list

: '== 6. Filter to the password policy ============'
LC_ALL=C grep -E '^.{8,}$' mut.list | LC_ALL=C grep '[A-Z]' | LC_ALL=C grep '[a-z]' | LC_ALL=C grep '[0-9]' > policy.list || true
wc -l policy.list

: '== 7. Crack ===================================='
hashcat -m 0 -a 0 hash.txt policy.list < /dev/null || true

: '== 8. Show cracked ============================='
hashcat -m 0 hash.txt --show < /dev/null
)
