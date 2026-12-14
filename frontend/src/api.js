const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000"

export async function sendChat(question, history = []) {
  const res = await fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, history }),
  })

  if (res.status === 422) {
    return {
      answer: "Please type a question between 1 and 500 characters.",
      pipeline: null,
      rows: [],
      error: "invalid_input",
    }
  }

  if (!res.ok) {
    return {
      answer: "The server hit an error while answering. Please try again.",
      pipeline: null,
      rows: [],
      error: "server_error",
    }
  }

  return res.json()
}

export async function checkHealth() {
  try {
    const res = await fetch(`${API_URL}/health`)
    return res.ok
  } catch {
    return false
  }
}