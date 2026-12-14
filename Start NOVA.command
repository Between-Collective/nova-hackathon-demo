#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://127.0.0.1:3767/
if ! curl -fsS --max-time 2 http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
  open -g -a Ollama
  for i in {1..40}; do
    sleep 0.3
    curl -fsS --max-time 1 http://127.0.0.1:11434/api/tags >/dev/null 2>&1 && break
  done
fi
if ! curl -fsS --max-time 2 http://127.0.0.1:11434/api/tags | grep -q 'qwen3:4b-instruct-2507-q4_K_M'; then
  echo 'Open Ollama and install the model with ollama pull qwen3:4b-instruct-2507-q4_K_M before using live chat.'
  exit 1
fi
if curl -fsS --max-time 2 "$url" 2>/dev/null | grep -q 'Forma Events · Orbit'; then
  open "$url"
  exit 0
fi
if ! command -v node >/dev/null; then
  echo 'Install Node.js 22.3 or newer to start the workshop.'
  exit 1
fi
if [[ ! -d node_modules/embedded-postgres || ! -d node_modules/pg || ! -d node_modules/pdf-parse || ! -d node_modules/pdfkit ]]; then
  npm ci --no-audit --no-fund || exit 1
fi
node app.cjs &
server=$!
trap 'kill "$server" 2>/dev/null' EXIT
for i in {1..120}; do
  sleep 0.2
  kill -0 "$server" 2>/dev/null || exit 1
  if curl -fsS --max-time 1 "$url" 2>/dev/null | grep -q 'Forma Events · Orbit'; then
    open "$url"
    echo 'Keep this window open during the workshop. Press Control-C to stop.'
    wait "$server"
    exit
  fi
done
echo 'Could not open the workshop on port 3767.'
exit 1
