#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GO_REPO="${GO_REED_SOLOMON_DIR:-/home/suriya/Projects/go-reed-solomon}"

if [[ ! -d "$GO_REPO" ]]; then
  echo "ERROR: go-reed-solomon repo not found at $GO_REPO" >&2
  exit 1
fi

echo "==> Running Node.js math & codec checks..."
node "$ROOT/tests/verify_parity.mjs"

TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

VECTORS_JSON="$TMPDIR/vectors.json"
node "$ROOT/tests/verify_parity.mjs" --dump-vectors > "$VECTORS_JSON"

cat > "$TMPDIR/go.mod" <<EOF
module rs_parity_check

go 1.26.0

require (
	github.com/klauspost/reedsolomon v1.15.0
	golang.org/x/sys v0.50.0
)
EOF

cat > "$TMPDIR/main.go" <<'EOF'
package main

import (
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"

	"github.com/klauspost/reedsolomon"
)

type vector struct {
	Name        string   `json:"name"`
	K           int      `json:"k"`
	M           int      `json:"m"`
	OriginalLen int      `json:"originalLen"`
	InputHex    string   `json:"inputHex"`
	ShardsHex   []string `json:"shardsHex"`
}

// Mirrors go-reed-solomon/internal/codec.RSCodec.Encode exactly:
// shardSize = max(1, ceil(len(data)/k)), zero-padded data shards + klauspost enc.Encode.
func encodeLikeGoRepo(k, m int, data []byte) ([][]byte, int, error) {
	enc, err := reedsolomon.New(k, m)
	if err != nil {
		return nil, 0, err
	}
	origLen := len(data)
	shardSize := 1
	if origLen > 0 {
		shardSize = (origLen + k - 1) / k
	}
	shards := make([][]byte, k+m)
	for i := range shards {
		shards[i] = make([]byte, shardSize)
	}
	for i := 0; i < k; i++ {
		start := i * shardSize
		if start >= origLen {
			break
		}
		end := start + shardSize
		if end > origLen {
			end = origLen
		}
		copy(shards[i], data[start:end])
	}
	if err := enc.Encode(shards); err != nil {
		return nil, 0, err
	}
	return shards, origLen, nil
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: parity <vectors.json>")
		os.Exit(2)
	}
	raw, err := os.ReadFile(os.Args[1])
	if err != nil {
		panic(err)
	}
	var vectors []vector
	if err := json.Unmarshal(raw, &vectors); err != nil {
		panic(err)
	}

	for _, v := range vectors {
		input, err := hex.DecodeString(v.InputHex)
		if err != nil {
			panic(err)
		}
		shards, origLen, err := encodeLikeGoRepo(v.K, v.M, input)
		if err != nil {
			panic(err)
		}
		if origLen != v.OriginalLen {
			fmt.Fprintf(os.Stderr, "FAIL %s: origLen=%d want=%d\n", v.Name, origLen, v.OriginalLen)
			os.Exit(1)
		}
		if len(shards) != len(v.ShardsHex) {
			fmt.Fprintf(os.Stderr, "FAIL %s: shard count=%d want=%d\n", v.Name, len(shards), len(v.ShardsHex))
			os.Exit(1)
		}
		for i, s := range shards {
			got := hex.EncodeToString(s)
			if got != v.ShardsHex[i] {
				fmt.Fprintf(os.Stderr, "FAIL %s shard %d:\n  go=%s\n  js=%s\n", v.Name, i, got, v.ShardsHex[i])
				os.Exit(1)
			}
		}
		fmt.Printf("OK   %-38s (%d+%d, %d B)\n", v.Name, v.K, v.M, origLen)
	}
	fmt.Printf("PASS: %d/%d vectors match go-reed-solomon (klauspost/reedsolomon v1.15.0) byte-for-byte.\n", len(vectors), len(vectors))
}
EOF

echo "==> Cross-checking JS shards against klauspost/reedsolomon v1.15.0 (go-reed-solomon)..."
cp "$GO_REPO/go.sum" "$TMPDIR/go.sum"
go -C "$TMPDIR" run -mod=mod main.go "$VECTORS_JSON"
