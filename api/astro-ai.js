/* =========================================================
   COSMOS//BRUT — BACKEND SERVERLESS (ASTRO-IA CON GEMINI)
   ========================================================= */

export default async function handler(req, res) {
  // Solo permitir peticiones POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Falta configurar la variable de entorno GEMINI_API_KEY en el servidor.'
    });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido.' });
      }
    }

    const { prompt, discovery } = body || {};

    if (!prompt || typeof prompt !== 'string' || !discovery?.title) {
      return res.status(400).json({
        error: 'Petición incompleta: se requiere la pregunta y los datos del descubrimiento.'
      });
    }

    if (prompt.trim().length > 1500) {
      return res.status(400).json({
        error: 'La consulta es demasiado larga (máximo 1500 caracteres).'
      });
    }

    const safeTitle = String(discovery.title).slice(0, 300);
    const safeDate = String(discovery.date || 'No especificada').slice(0, 50);
    const safeDesc = String(discovery.description || 'Sin descripción adicional').slice(0, 2000);

    // Construcción del contexto astronómico para la IA
    const systemPrompt = `
Eres ASTRO-IA, el copiloto científico de un observatorio espacial neo-brutalista.
Responde siempre en español, de forma precisa, fascinante, clara y bien estructurada (sin usar Markdown complejo con asteriscos excesivos, usa guiones o saltos de línea limpios).

Contexto del hallazgo seleccionado por el usuario:
- Título oficial: ${safeTitle}
- Fecha de registro: ${safeDate}
- Descripción NASA: ${safeDesc}

Pregunta o instrucción del usuario:
${prompt}
    `.trim();

    // Llamada directa a la API REST de Google Gemini (clave protegida en cabecera HTTP)
    const geminiEndpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

    const aiResponse = await fetch(geminiEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: systemPrompt }]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1200
        }
      })
    });

    const rawText = await aiResponse.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }

    if (!aiResponse.ok) {
      const apiMsg = data?.error?.message || 'Error al comunicarse con Gemini API';
      const cleanMsg = String(apiMsg).replace(new RegExp(apiKey, 'g'), '[PROTECTED]');
      return res.status(aiResponse.status).json({ error: cleanMsg });
    }

    const replyText =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'No se recibió respuesta del núcleo de IA.';

    return res.status(200).json({ reply: replyText.trim() });
  } catch (error) {
    console.error('Error interno en /api/astro-ai:', error);
    return res.status(500).json({
      error: 'Fallo interno al procesar la consulta astronómica.'
    });
  }
}