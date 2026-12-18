$(document).ready(function() {
	
	$("a#clear-events").click(function(e) {
		e.preventDefault();
		$("ul#event-list").empty();
	});
	
});

//Adds a message to the events panel. colour is optional: the name of a theme colour from the top of style.css,
//eg logEvent("Food is running out", "bad"), or a hex colour such as "#e08a5f". Without it, the standard text colour is used
function logEvent(msg, colour) {
	var li = $("<li>" + msg + "</li>");
	if (colour) {
		li.css("color", colour.charAt(0) == "#" ? colour : "var(--" + colour + ")");
	}
	$("ul#event-list").append(li);
}