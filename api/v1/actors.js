/**
 * Threat Actors API Endpoint
 * GET /api/v1/actors - List all actors with filtering
 * GET /api/v1/actors?id=<uuid> - Get single actor
 *
 * Groups come only from threat_actors_commercial (api/_lib/commercialViews.js): the groups a
 * cleared source lists or reports a claim by, with id, name and listed_by.
 */

import { validateApiKey, hasScope, logRequest, errorResponse, jsonResponse, supabase, checkRateLimit, getRateLimitHeaders, getRotationWarningHeaders } from '../_lib/auth.js'
import { getCorsHeaders, handleCorsPreflightRequest } from '../_lib/cors.js'
import { ACTOR_VIEW, ACTOR_COLUMNS, UNSUPPORTED_ACTOR_FILTERS, shapeActor } from '../_lib/commercialViews.js'
import {
  validateSortField,
  validateSortOrder,
  validatePagination,
  isValidUUID,
  sanitizeSearch,
} from '../_lib/validators.js'

export const config = {
  runtime: 'edge'
}

export default async function handler(request) {
  const startTime = Date.now()
  const origin = request.headers.get('origin') || ''

  // Handle CORS preflight
  const preflightResponse = handleCorsPreflightRequest(request)
  if (preflightResponse) return preflightResponse

  // Only allow GET
  if (request.method !== 'GET') {
    return errorResponse('Method not allowed', 405, getCorsHeaders(origin))
  }

  // Validate API key
  const auth = await validateApiKey(request.headers.get('authorization'))
  if (!auth) {
    return errorResponse('Invalid or missing API key', 401)
  }

  // Check scope
  if (!hasScope(auth.scopes, 'read')) {
    return errorResponse('Insufficient permissions', 403)
  }

  // Check tier - API access requires team+
  if (!['team', 'enterprise'].includes(auth.tier)) {
    return errorResponse('API access requires Team plan or higher', 403)
  }

  // Enforce rate limits (distributed via Redis when available)
  const rateLimit = await checkRateLimit(auth.keyId, auth.rateLimits.perMinute)
  if (!rateLimit.allowed) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': String(rateLimit.resetIn),
        ...getRateLimitHeaders(rateLimit),
        ...getCorsHeaders(origin)
      }
    })
  }

  const url = new URL(request.url)
  const params = url.searchParams

  try {
    // Single actor lookup
    const actorId = params.get('id')
    if (actorId) {
      // Validate UUID format
      if (!isValidUUID(actorId)) {
        return errorResponse('Invalid actor ID format', 400, getCorsHeaders(origin))
      }

      const { data: row, error } = await supabase
        .from(ACTOR_VIEW)
        .select(ACTOR_COLUMNS)
        .eq('actor_id', actorId)
        .maybeSingle()

      if (error || !row) {
        return errorResponse('Actor not found', 404, getCorsHeaders(origin))
      }

      const data = shapeActor(row)

      const response = jsonResponse({ data }, 200, {
        ...getCorsHeaders(origin),
        ...getRotationWarningHeaders(auth)
      })
      await logRequest({ ...auth, responseTime: Date.now() - startTime }, request, response)
      return response
    }

    // List actors with filtering
    const unsupported = UNSUPPORTED_ACTOR_FILTERS.filter((name) => params.has(name))
    if (unsupported.length > 0) {
      return errorResponse(
        `Filter not available on this endpoint: ${unsupported.join(', ')}. Use search.`,
        400,
        getCorsHeaders(origin)
      )
    }

    let query = supabase
      .from(ACTOR_VIEW)
      .select(ACTOR_COLUMNS, { count: 'exact' })

    const search = sanitizeSearch(params.get('search'))
    if (search) {
      query = query.ilike('name', `%${search}%`)
    }

    // Validated pagination
    const { page, limit, offset } = validatePagination(
      params.get('page'),
      params.get('limit')
    )

    // Validated sorting
    const sortBy = validateSortField('actors', params.get('sort_by'))
    const sortOrder = validateSortOrder(params.get('sort_order'))

    query = query
      .order(sortBy, { ascending: sortOrder === 'asc' })
      .range(offset, offset + limit - 1)

    const { data: rows, error, count } = await query

    if (error) {
      // Don't expose internal error details
      console.error('Database error:', error)
      return errorResponse('Failed to fetch actors', 500, getCorsHeaders(origin))
    }

    const data = rows.map(shapeActor)

    const response = jsonResponse({
      data,
      pagination: {
        page,
        limit,
        total: count,
        pages: Math.ceil(count / limit)
      }
    }, 200, {
      ...getCorsHeaders(origin),
      ...getRotationWarningHeaders(auth)
    })

    await logRequest({ ...auth, responseTime: Date.now() - startTime }, request, response)
    return response

  } catch (err) {
    console.error('API Error:', err)
    return errorResponse('Internal server error', 500, getCorsHeaders(origin))
  }
}
