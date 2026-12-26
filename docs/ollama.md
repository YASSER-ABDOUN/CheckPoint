# Local Ollama setup

The default port is 11434. Settings → AI Assistant accepts ports 1024–65535 on 127.0.0.1 only. Apply the selected model and port before testing.


Install Ollama from its official distribution and use its own interface to install a suitable local model. Start the local service on 127.0.0.1 port 11434. Checkpoint does not download a model. In Settings → AI Assistant choose Ollama and Apply, then click Discover local models to query [the local tags endpoint](https://docs.ollama.com/api/tags). Select the installed model or type its exact name and Apply again. Keep privacy mode off only for approved service use.

Open the floating panel and ask a short test question. Inspect the body, then approve. If the service is offline, check that it is running on this computer. Check model spelling and available RAM, then increase the first response allowance for a slow cold start. Stop interrupts the request. Switch to offline for built-in documentation without network calls. This host did not validate real model inference.
