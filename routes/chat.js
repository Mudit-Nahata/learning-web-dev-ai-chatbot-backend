const express = require("express");
const router = express.Router();

// POST /api/chat - Handle chat messages (non-streaming)
router.post("/chat", async (req, res) => {
  // Step 1: Extract data from request
  const { message, model } = req.body;

  // Step 2: Validate input
  if (!message) {
    return res.status(400).json({
      error: "Message is required",
    });
  }

  // Step 3: Determine AI provider
  const isGroqModel =
    model?.includes("llama-3.3") ||
    model?.includes("deepseek-r1") ||
    model?.includes("gemma2");

  try {
    if (isGroqModel) {
      // Step 4a: Call Groq API
      const response = await callGroqAPI(message, model);
      res.json(response);
    } else {
      // Step 4b: Call Ollama API
      const response = await callOllamaAPI(message, model);
      res.json(response);
    }
  } catch (error) {
    // Step 5: Handle errors
    console.error('AI API Error:', error);
    res.status(500).json({
      error: 'Failed to get AI response',
      details: error.message
    });
  }
});

// POST /api/chat/stream - Streaming chat endpoint
router.post('/chat/stream', async (req, res) => {
  const { message, model } = req.body;
  
  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  // Set up Server-Sent Events headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': 'http://localhost:3000',
    'Access-Control-Allow-Credentials': 'true'
  });

  try {
    const isGroqModel = model?.includes('llama-3.3') || 
                       model?.includes('deepseek-r1') || 
                       model?.includes('gemma2');

    if (isGroqModel) {
      await streamGroqResponse(res, message, model);
    } else {
      await streamOllamaResponse(res, message, model);
    }
  } catch (error) {
    res.write(`data: ${JSON.stringify({ 
      error: 'Streaming failed', 
      details: error.message 
    })}\n\n`);
    res.end();
  }
});

// Helper function: Call Groq API
async function callGroqAPI(message, model) {
  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model,
        messages: [{ role: "user", content: message }],
        temperature: 0.7,
        stream: false
      }),
    }
  );

  const data = await response.json();

  return {
    message: data.choices[0].message.content,
    model: `Groq ${model}`,
    timestamp: new Date().toISOString(),
  };
}

// Helper function: Call Ollama API
async function callOllamaAPI(message, model) {
  const response = await fetch("http://localhost:11434/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: model || "llama2",
      prompt: message,
      stream: false,
    }),
  });

  const data = await response.json();

  return {
    message: data.response,
    model: `Ollama ${model}`,
    timestamp: new Date().toISOString(),
  };
}

// Helper function: Stream Groq response
async function streamGroqResponse(res, message, model) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: model,
      messages: [{ role: 'user', content: message }],
      temperature: 0.7,
      stream: true  // Enable streaming!
    })
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value);
    const lines = chunk.split('\n');

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const data = line.slice(6);
        
        if (data === '[DONE]') {
          res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
          return;
        }

        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.delta?.content;
          
          if (content) {
            res.write(`data: ${JSON.stringify({ 
              chunk: content,
              model: `Groq ${model}` 
            })}\n\n`);
          }
        } catch (e) {
          // Skip invalid JSON
        }
      }
    }
  }
  
  res.end();
}

// Helper function: Stream Ollama response  
async function streamOllamaResponse(res, message, model) {
  const response = await fetch('http://localhost:11434/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model || 'llama2',
      prompt: message,
      stream: true  // Enable streaming!
    })
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value);
    const lines = chunk.split('\n');

    for (const line of lines) {
      if (line.trim()) {
        try {
          const data = JSON.parse(line);
          
          if (data.response) {
            res.write(`data: ${JSON.stringify({ 
              chunk: data.response,
              model: `Ollama ${model}` 
            })}\n\n`);
          }
          
          if (data.done) {
            res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
            return;
          }
        } catch (e) {
          // Skip invalid JSON
        }
      }
    }
  }
  
  res.end();
}

module.exports = router;
