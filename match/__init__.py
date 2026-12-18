"""
Migrations only. This app has no models, views or templates any more.

Version 1.0.0 stored matches in the tables of this app. The ``games`` app took over (``games`` migration 0002 copies
every old match), and migration 0009 here verifies that copy and then drops the old tables. The package has to stay
so that a database coming straight from 1.0.0 can still walk through migrations 0001-0008 and reach 0009. Without
it Django could not build the migration graph and the old matches would be stranded.

It can be deleted once nobody upgrades from 1.0.0 any more (after that, squash or drop its history by hand).
"""
