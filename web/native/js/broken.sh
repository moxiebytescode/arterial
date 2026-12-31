# For the *_broken.sh beside this file. A copy is caught only if the test that is about its fault fails there, and that on
# an assertion. A copy that does not start, a wrong path or another failing test shows nothing.

# The tests have to pass on the page as it is. The log goes to $all/log.
whole() { # TEST_FILE
  node --test "$1" >"$all/log" 2>&1 || { echo "the tests fail without a fault"; cat "$all/log"; exit 1; }
}
# Runs the tests with the copy that the variables of the caller name. CAUGHT begins the name of the test, and no other's.
caught() { # NAME CAUGHT TEST_FILE LOG
  if node --test --test-reporter=tap "$3" >"$4" 2>&1; then echo "NOT CAUGHT: $1"; return 1; fi
  awk -v name="$2" '
    /^(not )?ok [0-9]+ - / {
      bad = /^not /; said = $0; sub(/^(not )?ok [0-9]+ - /,"",said)
      mine = index(said,name) == 1
      if (mine) { found++; failed = bad }
    }
    mine && bad && /^  code: .ERR_ASSERTION.$/ { asserted = 1 }
    END { exit !(found == 1 && failed && asserted) }
  ' "$4" || { echo "caught for another reason: $1"; cat "$4"; return 1; }
  echo "caught: $1"
}
