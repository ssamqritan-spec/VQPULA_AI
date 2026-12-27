/* Order parser. Only a whole, unambiguous order acts on a campaign;
   everything else (questions included) goes to the AI chat. */
(() => {
  'use strict';
  const THE = '(?: (?:the|this|my))?(?: active| current)?(?: campaign)?';
  const RULES = [
    ['interval', /^(?:set |change )?(?:the )?interval (?:to )?(\d+)(?: ?(?:m|min|mins|minute|minutes))?$/],
    ['stop', new RegExp(`^(?:stop|abort)${THE}$`)],
    ['pause', new RegExp(`^pause${THE}$`)],
    ['resume', new RegExp(`^(?:resume|launch|start|execute)${THE}$`)],
    ['find', /^(?:find|search|discover|scan)(?: for)?(?: me)?(?: \d+| some| the)? (?:groups?|community|communities)(?: (?:in|for|near) .+)?$/],
    ['analyse', /^(?:analy[sz]e(?: the)? (?:performance|results)|show(?: me)?(?: the)? (?:performance|results))$/],
    ['status', /^(?:(?:status|progress)(?: report)?|report)$/]
  ];
  const parse = raw => {
    const text = String(raw).toLowerCase().trim().replace(/\s+/g, ' ').replace(/^please | please$|[.!]+$/g, '');
    for (const [name, rule] of RULES) {
      const m = text.match(rule);
      if (m) return { name, value: m[1] === undefined ? null : +m[1], text };
    }
    return null;
  };
  if (typeof module !== 'undefined') module.exports = parse;
  else window.AX.parseOrder = parse;
})();
