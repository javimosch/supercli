/**
 * JSON for embedding in an inline <script>. Escaping "<" stops a stored value
 * such as "</script>" from ending the block and running as markup.
 */
module.exports = (value) => String(JSON.stringify(value)).replace(/</g, "\\u003c")
