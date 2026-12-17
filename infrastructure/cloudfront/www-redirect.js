// CloudFront Function, runtime cloudfront-js-2.0, event type: viewer request.
// Sends every www.cadendengel.com request to https://cadendengel.com with a 301, keeping the
// path and query string. Any other host (the apex, the *.cloudfront.net name) passes through.
// Plain cloudfront-js-2.0 syntax only: no modules and no Node APIs.
function handler(event) {
  var request = event.request;
  var hostHeader = request.headers.host;
  var host = hostHeader && hostHeader.value ? hostHeader.value.toLowerCase() : '';

  if (host !== 'www.cadendengel.com') {
    return request;
  }

  var parts = [];
  var querystring = request.querystring || {};
  Object.keys(querystring).forEach(function (key) {
    var entry = querystring[key];
    var values = entry.multiValue && entry.multiValue.length ? entry.multiValue : [entry];
    values.forEach(function (item) {
      parts.push(key + '=' + item.value);
    });
  });
  var query = parts.length ? '?' + parts.join('&') : '';

  return {
    statusCode: 301,
    statusDescription: 'Moved Permanently',
    headers: {
      location: { value: 'https://cadendengel.com' + request.uri + query },
    },
  };
}
