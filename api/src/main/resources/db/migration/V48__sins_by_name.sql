-- "Greed" alone read bare (owner 2027-01-02): each sin is "Sin of Greed", beside "Original Sin". Renamed in place, as in V47.
update titles set name = 'Sin of ' || name
where game_id = 'mlbb' and name in ('Pride', 'Greed', 'Wrath', 'Envy', 'Gluttony', 'Lust');
