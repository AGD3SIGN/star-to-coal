#!/bin/bash
# Double-click this file on your Mac to start the game.
cd "$(dirname "$0")"
(sleep 1.5; open "http://localhost:3000/tv") &
node server.js
