$(document).ready(function() {
	
	$("a#clear-events").click(function(e) {
		e.preventDefault();
		$("ul#event-list").empty();
	});
	
});

function logEvent(msg) {
	$("ul#event-list").append("<li>" + msg + "</li>");
}